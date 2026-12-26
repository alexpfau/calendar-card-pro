# Year View

A year stands month under month, a row each, as on a year planner on the wall, and scrolls on into the
next one. It suits a tablet or a big screen in a hallway or an office, where people look up when the next
break is and how far off it is.

## 📅 A Row for Every Month

```yaml
type: custom:calendar-card-pro
profiles:
  - name: Family
    calendars:
      - calendar.family
      - calendar.school
view: year
toolbar:
  show: true
```

- **Each row is a month and each column a date,** 1 to 31. The weekday stands in every day, and
  weekends are shaded.
- **The year begins with this month.** The heading names the months you see, "Dec 2026 – Aug 2027".
- **Scroll or swipe up and down** to go on, and it rests on a whole month. ‹ and › turn as many months as
  you see, and the home button comes back. The months reach from a year before this one to two after it.
- **It needs a wide card.** From about 600 px a year has room for its 31 days. A narrower card, such as
  one on a phone, shows the same year as [a list of dates](#a-year-as-a-list-of-dates).
- **In the visual editor,** Year has a row under **Layouts** for every setting on this page. To start in
  it, choose it on [Start & Layout Switcher](/features/editor#where-the-card-opens).
- **Every calendar's events are loaded for the whole year** when the card first shows one, and for
  another year when you come to it. Until they are here, "…" stands under the name of each of its months.

### All Twelve Months at Once

The rows keep a height that reads well, so a card shows as many months as it has room for: nine on one of
760 px, all twelve from about 910 px. For a wall that should show the year at one glance, turn the
scrolling off. The rows then shrink until all twelve fit, with shorter weekdays, and ‹ and › turn a whole
year:

```yaml
view: year
year:
  planner:
    scroll: off
```

| Option                    | Type   | Default | Description                                                                                                                                         |
| ------------------------- | ------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `year → planner → scroll` | string | `auto`  | `auto`: the months go on up and down inside the card, in rows that read well. `off`: one year at a time, all its twelve months in the card's height |

::: details How Tall the Card Is
Where nothing sets its height, a card takes what twelve months need, about 910 px, and never more than
the screen, so the rest is a scroll away. With `scroll: off` it is always as tall as its year.
`card_height` and `card_max_height` set another height.

A finger on the months scrolls the months, not the page. To move a dashboard past the card, start on its
heading or beside it.
:::

## 🧳 Trips, Birthdays & What Repeats

Year draws all-day events and events of a full day or longer. An appointment at 10:00 isn't drawn, or
a year of them would bury the trips.

- **A trip or a break** is a bar over its days, with its profile's avatar and its title, cut at
  the bar's end. In a short bar the title takes the avatar's room, and where not even its first letters
  fit, the avatar stands alone. An arrow says that it goes on in the next month.
- **What happens once,** such as a birthday or a public holiday, is an avatar on its day with the
  title beside it, as far as there is room up to the next one. A day with several of them has their
  number in the avatar's place, and their titles beside it.
- **What repeats** steps back: a title that comes more than twelve times a year, such as the bins, is a
  small icon beside the weekday on each of its days, and its name stands once a month where there is
  room. The icon is the calendar's own [`label`](/features/event-content), such as `mdi:recycle`,
  else the profile's avatar.
- **Days that are over** are paler.

### Which Calendars a Year Shows

By default all of them. `sources` names the calendars or profiles a year is for, and leaves out what
fills every week:

```yaml
view: year
year:
  sources:
    - family
    - calendar.school_holidays
```

| Option           | Type | Default | Description                                                                           |
| ---------------- | ---- | ------- | ------------------------------------------------------------------------------------- |
| `year → sources` | list | -       | The calendars and profiles a year shows, by entity or by profile `id`; all when unset |

### School Breaks Behind the Rest

A break or a holiday says something about its days rather than filling them. `day_tint` on its calendar
shades those days instead of drawing a bar, so a trip in the summer break has the row to itself:

```yaml
profiles:
  - name: School
    color: '#7b1fa2'
    avatar: mdi:school
    calendars:
      - entity: calendar.school_breaks
        day_tint: true
```

- **A light tint of the calendar's color** lies behind the days, with a line at their foot and the name
  on the first of them, on a later one only where that has no room. A press on the name opens its
  details, and one on a day opens the day.
- **A name longer than its days** runs on past them where nothing is in the way. Where no room is left,
  "+1" under the month's name counts it, and a press on that lists it.
- **Up to three shades** lie over each other where breaks share a day, each lighter for it, with a line
  for two of them.
- **Only all-day events shade.** [Month view](/features/month-view#shading-the-days-of-a-school-break) does the
  same; the list of dates shows such an event as any other.

### Trips at the Same Time

Trips that share a day stand in rows, and the month grows with them. `max_rows` says how far:

| Option            | Type   | Default | Description                                                                              |
| ----------------- | ------ | ------- | ---------------------------------------------------------------------------------------- |
| `year → max_rows` | number | `4`     | The most rows of trips in a month, `2` at the least, or `0` for as many as a month needs |

What finds no row is counted over its days, "+3 more". With [`scroll: off`](#all-twelve-months-at-once), a
card with a set height brings the rows closer together first, then a month draws fewer of them, two at
the least, before the year scrolls.

## 👆 Looking Closer

In every form of the year, what you press is what opens:

- **A trip, a birthday or a holiday,** its title too, opens its
  [details](/features/actions#event-details), whatever else is on the day.
- **Anywhere else on a day,** the small icons of what repeats too, opens
  [the whole day](/features/actions#opening-a-day) inside the card, appointments included. **← Year**
  leads back.
- **A number** in an avatar's place lists the events it counts, and **"+3 more"** lists those three.
- **A press on a month's name** goes to that month in [Month view](/features/month-view), on a card
  whose [layout switcher](/features/header-toolbar#switching-between-layouts) offers it. **← Year**
  leads back, as Escape and the browser's Back do, and a day opened there leads back to the month
  first. The card still remembers Year, so a reload shows the year.

A press on a day opens it whatever [`day_tap_action`](/features/actions#running-another-action-from-a-day)
says, or lists it with `day-panel`.
[`event_tap_action`](/features/actions#tapping-an-event) applies as everywhere.

::: details From the Keyboard
The year is one stop for Tab. The arrows move by a day and by a month, Home and End go to the ends of
the month, and Page Up and Page Down turn the months you see. With [months side by
side](#months-side-by-side), up and down move by a day and left and right by a month. Enter
opens the day and Space lists it, each event a stop of its own there. Before the 1st is the
month's name, where Enter goes to the month and Space lists what "+3 more" stands for. A screen reader
hears how much each day holds and what, appointments and to-dos included, each person's after their
name. Months side by side read as a table, a column for each month and a row for each date, ‹ and › say
the months they lead to, and the home button, pressed with a key, goes on to today in a grid of days.
:::

## 📃 A Year as a List of Dates

A phone has no room for 31 columns, so there a year is one column: every event that lasts a day or
longer, from today on, under the name of its month. The rows of months are called Planner and this list
Dates. They are modes of one year, as [Month Columns](#months-side-by-side) is, and a wide card can
show any of them:

```yaml
view: year
year:
  mode: dates
```

| Option         | Type   | Default   | Description                                                                                                                                                                                          |
| -------------- | ------ | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `year → mode`  | string | `planner` | `planner`: a row per month where the card is wide enough, else the list. `month_columns`: months side by side. `dates`: the list at every width                                                      |
| `year → modes` | list   | -         | The modes viewers can pick from the button beside the heading. Unset, `planner` and `month_columns`; name `dates` here to offer the list on a wide card too. The one Year opens in is always offered |

- **Each event has its face, its title and its days.** One of several days says how long it is: "Wed,
  Dec 23 – Wed, Jan 6 · lasts 15 days".
- **What repeats** more than twelve times a year, such as the bins, stands in one line at the end of
  each month with its dates: "Recycling 17, 31". More than five dates in a month are counted, "Class
  30×". A press on the line gives every date a row under it. A year that holds nothing else has a row
  for each date at once.
- **An event that runs into another month is named there too,** first in the month: "since Wed, Dec
  23, until Wed, Jan 6".
- **What is over is folded away** behind "Earlier" at the top, with the number of events. Another year
  than this one is listed whole.
- **A press on an event opens its details.** The calendar button at the end of a row opens
  [its day](/features/actions#opening-a-day).
- **Going from one mode to the other,** or turning a tablet, keeps the year and the day you were
  reading.

With [`show_countdown`](/features/event-content#countdown-display) on, a row counts down to its event; all-day events
need `show_countdown_allday` as well. Both can be set for Year alone, under `year`.

::: details How Tall the List Is
A year of events is many screens long, so the list scrolls inside the card, with the month's name at the
top. Where nothing sets the card's height, the card takes up to 760 px, or 632 px without a toolbar, and
never more than the screen. A year with less in it makes a shorter card. `card_height` and
`card_max_height` set another height.
:::

## 🗂️ Months Side by Side

Month Columns turns the planner by a quarter: every month is a column, its days run down it, and you
go on through the year sideways. It suits a tablet or a wall where twelve rows are too small to read,
as it shows fewer months at a time, each with room for its titles.

```yaml
view: year
year:
  mode: month_columns
```

- **As many months as stay readable** stand side by side, at least 150 px each: eight on a card of
  1,280 px, twelve on one of 1,920 px, two on a phone. They begin with this month, or in
  [the year you set](#where-the-year-begins).
- **Swipe or scroll sideways** to go on, and it rests on a whole month. ‹ and › turn as many months as
  you see, and the home button comes back. The months reach from a year before this one to two after it,
  and at either end that arrow is off.
- **A trip or a break** stands upright over its days at the edge of its month, trips at the same time
  one beside another. Its title is turned to read from top to bottom, and where not even its first
  letters fit, the avatar stands alone.
- **What is on a single day** has that day's row, with its avatar and its title.
- **[`max_rows`](#trips-at-the-same-time)** says how many trips stand side by side at most. A month has
  only so much room for them, and "+3" counts the rest.
- **[`day_tint`](#school-breaks-behind-the-rest)** shades the days here too, with a line at the month's edge.
  The name stands beside the first day, after what is on it, and over two rows where the first two are free.

The menu beside the heading, which says "8 Months", changes how many you see on this device, with
**Auto** for as many as stay readable. `months` sets the number for the card. With `12` a whole year
stands side by side and ‹ and › turn a year:

| Option                          | Type             | Default | Description                                                                                  |
| ------------------------------- | ---------------- | ------- | -------------------------------------------------------------------------------------------- |
| `year → month_columns → months` | string or number | `auto`  | `auto` for as many as stay readable, or `1` to `12`; no more than fit at about 96 px a month |

A day is 24 px high where nothing sets the card's height. In a height it is given, the days grow or
shrink to fill it, down to 16 px, and below that they scroll under the months' names.

## 🔀 Year in the Layout Switcher

The toolbar's [layout switcher](/features/header-toolbar#switching-between-layouts) offers Year beside the
other layouts by default, so a card that opens in another layout has the year one press away. Its
file and its events load the first time someone presses it. It opens on the year of the date you were on,
with that month in view, and the next layout opens where you scrolled or turned the year to, or on the date you picked there. To leave it out, uncheck **Year** under
**Layouts in Switcher** on Start & Layout Switcher in the visual editor, or name the other layouts:

```yaml
toolbar:
  show: true
  view_switcher_layouts: [list, column, grid, month]
```

## 🗓️ Where the Year Begins

A school or a business may plan from another month. `start_month` sets it:

```yaml
view: year
year:
  start_month: 9
```

| Option               | Type             | Default   | Description                                                                                 |
| -------------------- | ---------------- | --------- | ------------------------------------------------------------------------------------------- |
| `year → start_month` | string or number | `current` | `current` for this month, `january` for the calendar year, or a month's number, `1` to `12` |

With a month of its own, the year shown is the one that holds today: with `9`, a card in May shows
last September to August. Fewer than twelve [months side by side](#months-side-by-side) stay inside that
year with this month in view: they begin with the year's first month while this one fits beside it, else
with this month, and end with the year's last month at the latest.

## 📏 How Tall It Is

- **Where nothing sets the card's height,** a month is 62 px high and the year about 770 px.
- **In a panel view,** where the card is the whole page, the year fills the screen under the dashboard's
  header.
- **`card_height` and `card_max_height`** set another height.

In a height it is given, the months grow or shrink to fill it, down to 40 px. Where twelve don't fit
even then, the year scrolls, opening at this month.

- **Titles are as small as the weekdays,** 10 or 11 px, since a day has little room.
- **`event_font_size` scales it all:** with larger text every month grows, and the card needs more
  width before a year fits.

Every option of Year is in the [configuration reference](/reference/configuration#year-options).
