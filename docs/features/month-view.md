# Month

Month is a wall calendar: whole weeks, a row each, every event on its day.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_month_wide_v7.png" alt="A wide month card beside the to-do sidebar: October 2026 in six weeks under a toolbar with the layout switcher, multi-day plans such as a business trip and a weekend at the lake as bars across the days, the other events as lines, today's date filled with a count of 2 overdue to-dos beside it, and +N more where a day is full" width="1100"><br>

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.anna
  - calendars:
      - calendar.ben
view: month
toolbar:
  show: true # the month's name, and paging
```

## 🗂️ Full Month, Weeks & Day List

Month has three ways to be drawn, and viewers can switch among them.

| Mode       | `mode`       | Good for                                                                |
| ---------- | ------------ | ----------------------------------------------------------------------- |
| Full Month | `full_month` | The whole month, with its events in the days                            |
| Weeks      | `weeks`      | What comes next: this week and the ones after it                        |
| Day List   | `day_list`   | A small month and a list of its days: a phone, or a half-wide wall card |

```yaml
view: month
month:
  mode: weeks
```

| Option          | Type   | Default      | Description                                                                                                                                                           |
| --------------- | ------ | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `month → mode`  | string | `full_month` | The one Month opens in                                                                                                                                                |
| `month → modes` | list   | all          | The ones viewers can pick with the [mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn). Where the list leaves `mode` out, Month opens in its first |

In the visual editor these are under **Modes**, on Month's **How It Opens**.

Full Month and Weeks need room for titles. On a narrow card, every mode draws the [small month](#the-narrow-month).
Picking a date from the month heading on a wide card moves the selection tile without moving the dates.
The tile switches instantly if your device is set to reduce motion.

## 📅 Full Month

Six weeks, starting with the one that holds the 1st. With `start_date`, it is the month of that day; for
`start_of_week` and `today+1` it stays today's.

- **Today** has a filled tile. `today_indicator: false` leaves it out.
- **Days of the months around it** are dimmed. Every 1st says its month, such as "Dec 1", unless `show_month: false`. The
  [small month](#the-narrow-month) shows the number alone, and its heading and the list's dates name the month.
- **Finished events** stay, dimmed. `show_past_events: false` in `month:` hides them.
- **On a low card,** with room for less than two events a day, it is drawn as the [Day List](#day-list).

### Paging Through Months

With the toolbar, the arrows and a sideways swipe turn a month, and the calendar button picks any other. **Today**
leads back. The month slides up to the next one and down to the one before, by exactly one month, as if you had scrolled there. A quick swipe turns it at once, a slow one as you lift. On a card that scrolls on its own, at
full size, in a panel view or with a set `card_height`, a swipe up or down on the weeks turns the month as well, unless
the card is too low for its weeks, which a swipe then scrolls. A card that grows with the page leaves up and down to
the page, so it still scrolls past the card, and so does one on a phone unless you gave it a height. Another layout opens on the day you had chosen in Month, and Month on the day you were at there.
[Search](/features/header-toolbar#searching-the-card) turns to the month of the event you pick.

## ⏩ Weeks

This week and the ones after it, so a wall tablet always shows what is ahead, and never a month that is nearly over.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_month_coming_weeks.png" alt="A wide month card showing four weeks from Monday, October 19 to Sunday, November 15 rather than the calendar month: its heading reads October 2026, Wednesday the 21st is today, no day is dimmed, and November 1 carries its month's name where the new month begins" width="1100"><br>

```yaml
view: month
month:
  mode: weeks
  weeks:
    count: 3
```

| Option                   | Type   | Default | Description                                                                                           |
| ------------------------ | ------ | ------- | ----------------------------------------------------------------------------------------------------- |
| `month → weeks → count`  | number | `4`     | How many weeks, `1` to `6`. Fewer are taller, so each day shows more                                  |
| `month → weeks → scroll` | string | `auto`  | `auto` scrolls on, week after week, where the card is tall enough. `'off'` turns page by page instead |

- **The first week** is this one, or the one that holds `start_date`.
- **The name on top** is the month of the first week's last day: the week from Monday, November 30 reads December.
- **Viewers choose the number of weeks** in the same menu as the mode.

### Scrolling Through the Weeks

The weeks scroll inside the card, up and down, without an end. Days not loaded yet show "…", and **Today** leads back.
A finger or a wheel on the weeks then moves them and not the page; one on the card's top moves the page. If you would
rather scroll the page, turn it off:

```yaml
view: month
month:
  mode: weeks
  weeks:
    scroll: 'off'
```

::: details When the Weeks Turn Page by Page

- On a card with less than about 320 pixels for the weeks. In a height you gave it a lower card will do, as long as each
  week has room for its dates and one event.
- On a [narrow card](#the-narrow-month), where they stand over the day's list, unless
  [that list goes on](#reading-on-under-the-month).
- Without the toolbar's [date navigation](/features/header-toolbar#paging-through-dates), they stay where they are.

:::

## 📱 Day List

A small month, a mark under each day that has something, and what is on. On a wide card the list stands beside the month
and goes on; on a narrow one it holds the day you choose.

```yaml
view: month
month:
  mode: day_list
```

- **A press on a day** chooses it. Press it again, or its name in the list, to
  [open the whole day](/features/actions#opening-a-day).
- **When the selected day changes**, the old tile shrinks and the new one grows without moving the dates.
  If your device is set to reduce motion, the tiles switch instantly.
- **The list** shows an event's title, time, place and forecast. The rest is in its
  [details](/features/actions#event-details).

### The List Beside the Month

From about 600 pixels, the list stands beside the month. Scroll it and it goes on day after day, and the month marks the
day you are reading and moves along. Scroll the month to look ahead: the name on top is then the month most of the days
in view belong to, and the other days are paler. A small button at its foot, such as "↑ Fri, Dec 25", leads back to where
you were.

| Option                      | Type   | Default | Description                                                                                                    |
| --------------------------- | ------ | ------- | -------------------------------------------------------------------------------------------------------------- |
| `month → day_list → scroll` | string | `auto`  | `auto` goes on where the card is tall enough. `'off'` shows the chosen day alone, beside the month or under it |

In the visual editor it is **After These Days**, on Month's **How It Opens**.

::: details When the List Goes Under the Month

- Where the card has less than about 320 pixels for it, or 145 in a height you gave it.
- On a phone, on its side as well, but for full size and a panel view the card fills. It then shows one day at a time, so
  that a finger scrolls the page.
- Beside an open [to-do sidebar](/features/todos#the-sidebar), on a card narrower than about 870 pixels. It
  [goes on there](#reading-on-under-the-month) as it does beside the month, and keeps the day you are reading.
- Without the toolbar's [date navigation](/features/header-toolbar#paging-through-dates) it stays beside the month, and
  ends with the six weeks shown.

:::

### The Narrow Month

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_month_narrow_v7.png" alt="A narrow month card: six weeks of October 2026 with a colored capsule under each day's number, a segment for each event and to-do, today highlighted, and Wednesday's events and to-dos listed under the weeks with their times" width="380"><br>

Below about 594 pixels, every mode draws the small month, with the chosen day's list under it: today's at first, or that of your
`start_date`, and after paging
today's again, or else the first of the month, or in Weeks the first day shown. Each event is a piece of
the mark under its day, in its calendar's color. The list shows what fits, and "+2 more" opens the rest.

To keep the wide month on a narrower card, or give it up sooner, set how narrow a day may be:

```yaml
view: month
month:
  min_day_width: 60 # wide down to 454 pixels
```

| Option                  | Type   | Default | Description                                                                           |
| ----------------------- | ------ | ------- | ------------------------------------------------------------------------------------- |
| `month → min_day_width` | number | `80`    | Narrowest a day may be, in pixels. Each pixel less keeps the wide month seven further |

In the visual editor it is **Minimum Day Width**, on Month's **Size & Spacing**, which also says what your card draws at
which width.

::: details Fine Points of the Narrow Month

- Once narrow, a card turns wide again 28 pixels later, so it never goes back and forth.
- An open [to-do sidebar](/features/todos#the-sidebar) takes its width from the month, which may turn narrow until it is
  closed. Its list then [goes on day after day](#reading-on-under-the-month).
- The [add button](/features/actions#add-event-button) dates a new event on the chosen day.
- On a card too low for a list, the weeks stand alone, and a press on a day opens the [Day Panel](#the-day-panel).
- Where larger text leaves no room for a weekday, on a phone set to it or with a large `weekday_font_size`, all seven go to
  fewer letters: "Tu" and "Th", and one letter each only where two don't fit.

:::

### Reading On Under the Month

At [full size](/features/actions#opening-the-card-full-size), the list under a small month goes on day after day as well.
So it does on a card that is wide itself, while an open [to-do sidebar](/features/todos#the-sidebar) leaves the list no
room beside the month. **Show week** folds the month to one week, so that most of the card is list, and **Show month**
brings it back.

A narrow card goes on too in a height, such as in a column on a wall tablet. A new card that opens in Month has
[one by itself](#how-tall-the-month-is); this one is lower:

```yaml
view: month
month:
  mode: day_list
  card_height: 700px
```

Rows chosen in a Sections dashboard's **Layout** tab are a height as well. On a phone the list shows one day at a time in
any height, so that a finger scrolls the page, but for full size and a panel view the card fills. `scroll: 'off'` under `day_list:` keeps it to one day
everywhere.

On a dashboard in **Full Month** mode, a scrolling Day List below the weeks ends with the
current page. Keep scrolling to move down the dashboard, or use the date arrows to turn to
another month. The list still scrolls across months at full size or when the to-do sidebar
alone moved it below the weeks.

::: details When a Card Counts as Wide

- From 594 pixels of its own width, whatever the to-do sidebar takes of it. Once narrow, it is wide again from 622.
- A larger `min_day_width` can make the month narrow on a wide card, with to-do lists or without. The same goes there: the
  list goes on, its small weeks scroll by hand, and a single long day scrolls.
- On a dashboard, a scroll that reaches the end of a list or a day goes on to the page.
- A wide card with less than about 320 pixels for the list, such as one on a phone held sideways, shows one day at a time,
  with the sidebar open or closed. In a height you gave it, but for a phone, the list goes on from about 145 pixels, and
  where a slot is lower still, only the weeks are left.
- Opening or closing the sidebar leaves the card as tall as it is, unless you wrote a narrow month another height. Closing it brings back the week or the month of the day
  you were reading.
- With `month → scroll: 'off'` a wide card shows one day at a time as well, under the month as beside it. A long day scrolls
  there, where a narrow card ends it with "+2 more".

:::

## 🟦 Bars & Lines

In a wide month, a timed event is a line: its color, its title and when it starts. An event over whole days is a bar
across them, and bars come first.

- **Where not all fit,** the day ends in "+2", or from four lines on in "+2 more". A press on that opens the [Day Panel](#the-day-panel).
- **[To-dos](/features/todos#on-calendar-days)** take the lines the events leave free. One due before the day's first event may take
  a line from the last.
- **Bars** are tinted in their calendar's color, `event_background_opacity: 20` unless you write another above `0`.

### Long Timed Events

A timed event of a full day or longer is a bar too, with its times at its ends, as
[in Grid](/features/grid-view#long-timed-events-as-banners). `multiday_banners: false` draws it as a line on each day.

### Shading the Days of a School Break

`day_tint` on a calendar shades the days of its all-day events, with a line and a name along the foot of the week,
instead of a bar. It suits school breaks and public holidays, which say something about a day rather than fill it:

```yaml
profiles:
  - name: School
    color: '#f4b400'
    calendars:
      - entity: calendar.school_breaks
        day_tint: true
```

| Option                 | Type    | Default | Description                                                                                                 |
| ---------------------- | ------- | ------- | ----------------------------------------------------------------------------------------------------------- |
| `calendars → day_tint` | boolean | `false` | Shade the days in Month and in [Year](/features/year-view). Other layouts draw the events as they always do |

In the visual editor it is **Shade Its Days** on the calendar's page.

::: details Where the Name Goes
In a busy week it moves up beside a date, and where that is taken too, the tint and the line stay without it: "+2 more"
counts it, and the day's panel names it. A narrow month shows the tint and the line, and the name in the day's list. Where
three breaks share a day, the third has its name alone.
:::

### The Day Panel

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_month_day_panel.png" alt="The wide month with Monday, October 19 open in the Day Panel over it: Anna's invoice to send, the boarding pass already checked off and the oven to clean, then the office, baby gym and book club with their times, each with its calendar's color and faces" width="1100"><br>

"+2 more" opens a panel with everything on that day. A press on an event there opens its details above the panel, and
Escape or Back returns to it. **Open Day** at its end shows the [whole day](/features/actions#opening-a-day) in the card.

It lists the whole day, whatever limits or order an Agenda has. To have a press on any day open this panel rather than the
whole day:

```yaml
day_tap_action:
  action: day-panel
```

## 📏 How Tall the Month Is

A month has one height, however busy it is. A card that opens in Month has 12 rows on a Sections dashboard while you give
it no height, or 10 without the toolbar. Elsewhere it is as tall as those, `760px` or `632px`, and in a panel view it
fills the screen. A card that opens elsewhere and offers Month
[is as tall](/features/layout-appearance#without-a-height), so it holds still as you switch.

```yaml
# On a Sections dashboard
view: month
grid_options:
  rows: 14
```

```yaml
# Anywhere else
view: month
month:
  card_height: 50rem
```

| Option                                      | Type   | Default                    | Description                                                                   |
| ------------------------------------------- | ------ | -------------------------- | ----------------------------------------------------------------------------- |
| `card_height`                               | string | as above                   | The whole card's height, with title and toolbar                               |
| `card_max_height`                           | string | `none`                     | The most it may have                                                          |
| `month → day_list → narrow_card_height`     | string | inherits `card_height`     | The same while the list is under the month                                    |
| `month → day_list → narrow_card_max_height` | string | inherits `card_max_height` | The same. With the height `auto`, the card grows with the day's list up to it |

On a phone, a maximum alone lets a quiet day stay short and a busy one list more:

```yaml
view: month
month:
  day_list:
    narrow_card_max_height: 40rem
```

`height` and `max_height` do nothing here. See
[Card Dimensions & Scrolling](/features/layout-appearance#card-dimensions-scrolling) for the lengths these take.

## 🔢 Week Numbers

`show_week_numbers: iso` puts each week's number in the corner of its first day, or beside the row on a narrow month. See
[Week Numbers & Visual Separators](/features/layout-appearance#week-numbers-visual-separators).

## 🌗 Shading the Weekend & Today

As in [Grid](/features/grid-view#shading-the-weekend), weekends have a light tint and today can have one:

```yaml
view: month
month:
  weekend_background_color: transparent
  today_background_color: 'color-mix(in srgb, var(--primary-color) 12%, transparent)'
```

In the visual editor they are **Weekend Shading** and **Today Shading** on Month's **Days**.

## 🔤 Text Sizes

The events in a wide month's days have sizes of their own. Larger text means fewer lines a day.

```yaml
view: month
month:
  cell_event_font_size: 14px
  cell_time_font_size: 12px
  day_font_size: 18px
```

| Option                         | Type   | Default | Description                                         |
| ------------------------------ | ------ | ------- | --------------------------------------------------- |
| `month → cell_event_font_size` | string | `12px`  | Titles, labels and "+2 more" in a wide month's days |
| `month → cell_time_font_size`  | string | `10px`  | Times there                                         |

Lists and the Day Panel take `event_font_size` and `time_font_size`, as List does.

## ⌨️ Keyboard

The month is one stop for Tab. From there:

| Press              | What it does                                                                  |
| ------------------ | ----------------------------------------------------------------------------- |
| Arrows, Home, End  | Move by a day or a week, and to the ends of the week                          |
| Page Up, Page Down | The month, or the weeks, before and after                                     |
| Enter              | Open the day. In a small month, choose it; its name in the list then opens it |
| Space              | Open the [Day Panel](#the-day-panel). In a small month, choose the day        |
| Escape             | Back to the day the list is at                                                |

The events in its days are reached through the panel. A screen reader reads each day with whose events it holds, and in a small
month the day its list opens on as you turn the page.

Where a list runs on under or beside a small month, Tab goes to **Skip the days**, which passes the list, and then into it.
**Back to calendar** under each day's name returns to the month. Only the keyboard sees these buttons.

## 🔀 Options That Start From a Different Default

Seven shared options start from a default of Month's own:

| Option                  | Type    | Default | Month Default |
| ----------------------- | ------- | ------- | ------------- |
| `show_past_events`      | boolean | `false` | `true`        |
| `event_gap`             | string  | `0px`   | `6px`         |
| `day_font_size`         | string  | `26px`  | `16px`        |
| `weekday_font_size`     | string  | `14px`  | `16px`        |
| `week_number_font_size` | string  | `12px`  | `13.5px`      |
| `month_font_size`       | string  | `12px`  | `16px`        |
| `vertical_line_width`   | string  | `2px`   | `3px`         |

They hold only where you write nothing: a line for the whole card reaches Month too. To keep Month's, or to have another
one there, write it in the block:

```yaml
day_font_size: 32px
month:
  day_font_size: 16px
```

**→ [Month in the configuration reference](/reference/configuration#month)** — every option, and
[what Month leaves out](/reference/configuration#in-month).
