# Year

Year shows the months ahead on one card, for a big screen in a hallway or an office: when is the next break, and how
far off is it?

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - name: Family
    calendars:
      - calendar.family
      - calendar.school
view: year
toolbar:
  show: true
```

It draws all-day events and events of a full day or longer: trips, breaks, birthdays, holidays. An appointment at
10:00 isn't drawn, or a year of them would bury the trips; a press on its day shows it. The year begins with this month and
scrolls on into the next. Nothing of it loads until someone opens it.

## 🗂️ Planner, Month Columns & Dates

Year has three ways to be drawn. Which suits depends on how wide the card is.

| Mode                                  | `mode`          | Good for                                                    |
| ------------------------------------- | --------------- | ----------------------------------------------------------- |
| [Planner](#the-planner)               | `planner`       | The whole year, a row per month: at its best on a wide card |
| [Month Columns](#months-side-by-side) | `month_columns` | A tablet, or a screen hung upright: fewer months, larger    |
| [Dates](#a-year-as-a-list-of-dates)   | `dates`         | A phone: one event under another                            |

| Option         | Type   | Default   | Description                                                                                                                                                                                    |
| -------------- | ------ | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `year → mode`  | string | `planner` | The one Year opens in. A card under 594 px opens in `dates` in the planner's place, and viewers can [pick the planner there](#on-a-narrow-card)                                                |
| `year → modes` | list   | all       | The ones viewers can pick with the [mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn). On a wide card `dates` is there only if named; a narrow one has it beside `planner` |

In the visual editor, Year has a row under **Layouts** with every setting on this page. A phone can open the
year another way than the wall does: **Mode on Narrow Cards**, on
[Start & Layout Switcher](/features/editor#where-the-card-opens).

## 📅 The Planner

Each row is a month and each column a date, 1 to 31, with the weekday in every day and weekends shaded.

- **A trip or a break** is a bar over its days, with its profile's avatar and its title. An arrow says that it goes
  on in the next month.
- **What happens once,** such as a birthday, is an avatar on its day with the title beside it, as far as there is
  room. Where a day has several, their number stands in the avatar's place.
- **What repeats** more than twelve times a year, such as the bins, is a small icon on each of its days, its name once
  a month. The icon is the calendar's own [`label`](/features/core-settings#available-options-for-entity-configuration-objects),
  such as `mdi:recycle`, else the profile's avatar.
- **Today** is marked by its date at the top, and its month by a tile around the name, so both are easy to find after
  scrolling.
- **Days that are over** are paler, and so is an all-day event past its calendar's
  [`allday_expires_at`](/features/filtering#retiring-all-day-events-during-the-day).
- **Scroll or swipe up and down** to go on, from a year before this one to two after it. ‹ and › turn as many months as you
  see, and the home button comes back. A ring around the arrow says that it waits for a calendar.

### On a Narrow Card

Where the 31 days don't all fit, the planner scrolls sideways as well as up and down. That is so where the calendar has
less than about 565 pixels, as beside open [to-do lists](/features/todos), and sooner with larger text.

- **The month names stay** at the side and the dates at the top, and the title of a long trip stays in view as long as
  some of the trip is.
- **It opens with today in view.** ‹ and › go to the 1st, or to today where it is among the months they lead to, and the home button
  goes to today.
- **Opening the to-do lists** keeps the planner. What counts is the width of the card, not what the lists leave.

A card that is narrow itself, under 594 pixels, such as a phone's, opens in [Dates](#a-year-as-a-list-of-dates), also where
the card's `mode` is `planner`. Viewers can pick **Planner** in the mode button's menu, and their device remembers it. To open a phone in the planner, say so for
[narrow cards](/features/header-toolbar#starting-another-way-on-a-narrow-card):

```yaml
narrow:
  view: year
  mode: planner
```

### All Twelve Months at Once

A card shows as many months as it has room for: nine at 760 pixels, all twelve from about 910. For a wall that should show
the year at one glance, turn the scrolling off:

```yaml
view: year
year:
  planner:
    scroll: 'off'
```

| Option                    | Type   | Default | Description                                                                                                                                                               |
| ------------------------- | ------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `year → planner → scroll` | string | `auto`  | `auto` scrolls the months inside the card. `off` fits all twelve into its height, and ‹ and › turn a whole year. Days that don't fit the width scroll sideways either way |

In the visual editor it is **After These Months**, with **Stop there, one year at a time** for `off`.

### Trips at the Same Time

They stand in rows, and the month grows with them. `max_rows` says how far:

| Option            | Type   | Default | Description                                                                |
| ----------------- | ------ | ------- | -------------------------------------------------------------------------- |
| `year → max_rows` | number | `4`     | The most rows of trips in a month, at least `2`; `0` for as many as needed |

What finds no row is counted over its days, "+3 more", and a press on that lists it. Side by side in
[Month Columns](#months-side-by-side), a narrow month may have room for only two.

## 🗂️ Months Side by Side

Month Columns puts the months side by side, the days of each running down its column.

```yaml
view: year
year:
  mode: month_columns
```

| Option                          | Type             | Default | Description                                                                                  |
| ------------------------------- | ---------------- | ------- | -------------------------------------------------------------------------------------------- |
| `year → month_columns → months` | string or number | `auto`  | `auto` for as many as stay readable, or `1` to `12`; no more than fit at about 96 px a month |

- **`auto` shows** eight months at 1,280 pixels, twelve at 1,920 and two on a phone, beginning with this one. Viewers
  change the number in the mode button's menu.
- **Swipe or scroll sideways** to go on, up to a year back and two ahead.
- **A trip** stands upright over its days, its title turned to read from top to bottom. Where the days scroll, a long
  trip's title stays in view as long as some of the trip is. What is on a single day has that day's row.
- **`max_rows`** says how many trips stand side by side.

## 📃 A Year as a List of Dates

Every event of the year, one under another, from today on under the name of its month.

```yaml
view: year
year:
  mode: dates
```

- **Each event** has its face, its title and its days, and one of several days says how long it is: "Wed, Dec 23 –
  Wed, Jan 6 · lasts 15 days". One that runs on into another month is named there too.
- **What repeats** more than twelve times a year stands in one line at the end of each month, with its dates: "Recycling
  17, 31". Past five in a month they are counted, "Class 14×". A press on the line gives each date a row.
- **This month** has a tile around its name. A press on any month's name
  [goes to that month](#looking-closer).
- **What is over** is folded away behind "Earlier" at the top.
- **‹ and ›** go on from the last date in view, and from the end of one year to the next, on a card without a height too:
  Dates never grows past 760px.
- **A press on an event** opens its details, and the calendar button beside it [its day](/features/actions#opening-a-day).

With [`show_countdown`](/features/event-content#countdown-display) under `year`, each row counts down to its event.

## 👆 Looking Closer

What you press is what opens.

- **A press on a trip, a birthday or a holiday** opens its [details](/features/actions#event-details), or what
  [`event_tap_action`](/features/actions#tapping-an-event) says.
- **A press anywhere else on a day** opens [the whole day](/features/actions#opening-a-day), appointments included. **← 2027**
  leads back, as Escape and the browser's Back do.
- **A press on "+3 more",** or on a number in an avatar's place, lists those events.
- **A press on a month's name** opens [Full Month](/features/month-view) when the switcher offers Month. If the card is
  too narrow or short, it shows the Day List instead. This doesn't change how Month opens from the switcher.
  **← 2027** goes back to Year.

Of the choices for [`day_tap_action`](/features/actions#running-another-action-from-a-day), only `day-panel` counts in Year: a
press on a day then lists it.

::: details From the Keyboard
The year is one stop for Tab. The arrows move by a day and by a month, Home and End go to the ends of the month, and
Page Up and Page Down turn the months you see. With months side by side, up and down move by a day, left and right by a month.
Enter opens the day, and Space lists its events. Before the 1st is the month's name, where Enter goes to the month and
Space lists what "+3 more" stands for.
:::

## 🎚️ Which Calendars a Year Shows

By default all of them. `sources` names the ones a year is for, and leaves out what fills every week:

```yaml
view: year
year:
  sources:
    - family
    - calendar.school_holidays
```

| Option           | Type | Default | Description                                                |
| ---------------- | ---- | ------- | ---------------------------------------------------------- |
| `year → sources` | list | all     | Calendars and profiles, by entity or by the profile's `id` |

### School Breaks Behind the Rest

`day_tint` on a calendar shades the days its all-day events cover, so a trip in the summer break has the row to itself:

```yaml
profiles:
  - name: School
    color: '#7b1fa2'
    avatar: mdi:school
    calendars:
      - entity: calendar.school_breaks
        day_tint: true
```

The break's name stands on its first day, or on the first with room, and a line marks its days. Up to three shades lie over each
other. The list of dates shows a break as any other event. [Month](/features/month-view#shading-the-days-of-a-school-break)
shades it too.

## 🗓️ Where the Year Begins

A school or a business may plan from another month:

```yaml
view: year
year:
  start_month: 9
```

| Option               | Type             | Default   | Description                                                                        |
| -------------------- | ---------------- | --------- | ---------------------------------------------------------------------------------- |
| `year → start_month` | string or number | `current` | `current` for this month, `january` for the calendar year, or a month, `1` to `12` |

The year shown is the one that holds today: with `9`, a card in May shows last September to August. Where Month Columns have
no room for all twelve, they show the part of it with this month.

## 📏 How Tall It Is

It depends on where the card stands and how the year is drawn.

- **Without a height,** Year is [as tall as any layout](/features/layout-appearance#without-a-height), and on a phone the
  dates take up to 760 pixels, then they scroll.
- **With `card_height: auto`,** the planner takes what twelve months need, about 910 pixels, and never more than the screen.
  With `scroll: 'off'` it is as tall as its year. Month Columns take 24 for a day.
- **In a panel view** the year fills the screen under the dashboard's header.
- **With [`card_height`](/features/layout-appearance#card-dimensions-scrolling)** the planner shows as many months as
  fit. With `scroll: 'off'` they grow or shrink to fill it, down to 40 pixels each. Where that isn't enough, they keep their
  usual height and the year scrolls, from today's month on.

Titles are as small as the weekdays, 10 or 11 pixels. `event_font_size` makes it all larger, and the card then needs
more width before all 31 days are in view.

## 🔀 Year in the Layout Switcher

The [layout switcher](/features/header-toolbar#switching-between-layouts) offers Year by itself. To leave it out, name the
others:

```yaml
views: [agenda, time_grid, month]
```

**→ [Year in the configuration reference](/reference/configuration#year)**, and the story
[Year on the Wall](/guide/year-on-the-wall).
