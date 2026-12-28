# Column List

A Column List runs the days on as a newspaper runs its text: down one column and on at the top of the next. It
suits a wall tablet, where one column leaves most of the card empty and the end of the week below the screen.
The columns scroll sideways without an end, through the coming days and back through the past ones.

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
agenda:
  mode: column_list
```

It is one of [Agenda's modes](/features/agenda), and shows each event as [List](/features/list-view) does. A
new card starts in it. Viewers pick it in the
[mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn)'s menu, also on a card that opens in
another mode. To leave it out there, write `modes: [list, day_cards, summary]` under `agenda:`.

## 📰 How the Days Run On

- **Every column is filled to its end.** A day that isn't through there goes on at the top of the next,
  under its date again, in gray. Its first two events stay with its date, and a column ends a little
  early rather than leave the day's last event on its own.
- **The day the card opens on starts a column,** and later days follow. Swipe, scroll or use the arrows to go
  on, and **Today** to come back. The heading names the month you are in.
- **A day picked,** by a press on the month, comes first. One that has nothing on it leads to the next that has.
- **The first column stands whole at the edge.** At the other one a column may be cut anywhere, which says that
  the days go on.
- **The card keeps its height,** however much there is to show:
  [10 rows](/features/layout-appearance#without-a-height), unless you give it another. With `card_height: auto` it is as
  tall as a month, 760 pixels with the toolbar, or as the screen where that is lower.
- **Where nothing comes for a year,** a line says how far the card looked, such as "No events found until
  December 2027". With `show_empty_days` the days go on. If a calendar couldn't be loaded there, the line names it
  instead, with **Retry**.

## ↔️ How Wide a Column Is

Every column has the same width on any card, so a wider card shows more of them:

```yaml
agenda:
  mode: column_list
  column_list:
    column_width: 320px
```

| Option                                | Type   | Default | Description                                                                                       |
| ------------------------------------- | ------ | ------- | ------------------------------------------------------------------------------------------------- |
| `agenda → column_list → column_width` | string | `260px` | How wide each column is: any CSS length from 160px but a percentage. Larger text makes them wider |
| `agenda → column_list → scroll`       | string | `auto`  | `auto` scrolls on without an end. `off` shows the days of `days_to_show`, page by page            |

In the visual editor the width is under **Column List**, on Agenda's **How It Opens**, and the scrolling is **After These
Days**, under **Days To Show** there. A width wider than the card gives one column as wide as the card.

## 🗓️ A Fixed Number of Days

Columns that scroll on don't use `days_to_show`. To see that many days and no more, turn the scrolling off:

```yaml
days_to_show: 5
agenda:
  mode: column_list
  column_list:
    scroll: 'off'
```

The card is then as low as its events allow. Where they need more columns than are in view, they scroll sideways, and the
arrows turn to the first day you haven't seen in full.

A card with any compact limit, `skip_first_events` or `latest_first` shows its days this way too, and so does one without
the toolbar's [date navigation](/features/header-toolbar#paging-through-dates).

## 🎛️ What It Takes from List

A Column List takes an option from `agenda → column_list`, then from `agenda → list`, then from `agenda`, then from
the card. So a List you have set up looks the same in columns, unless you say something else for them:

```yaml
agenda:
  mode: column_list
  list:
    show_location: false # List and Column List
  column_list:
    title_max_lines: 1 # Column List alone
```

The visual editor says **From List** beside such a value.
[Lanes](/features/list-view#a-column-per-profile) are List's alone.

## 📱 On Narrow & Low Cards

The card draws a [List](/features/list-view) instead where the columns have no room, as List is set, its height and its
lanes included:

- **narrower than 380 pixels,** as on a phone. Once a resize made it narrower, the columns come back at 408.
- **with less than about 320 pixels for its events.**

For a card that fills a wall tablet and is as tall as its events on a phone:

```yaml
agenda:
  mode: column_list
  list:
    card_height: auto
  column_list:
    card_height: calc(100dvh - var(--header-height, 56px))
```

::: details Keys, Long Events & the To-do Sidebar

- **With the keyboard,** ← and → scroll by a column while the columns have focus. Home goes back to where the card
  opens, and End to the last column loaded. Tab goes through the events in view, and then on to what follows the days.
- **An event taller than a column** is cut at its foot. **Show all** opens its details.
- **Dates stand at the top** of their day, whatever `date_vertical_alignment` says.
- **An event over several days** stands on the day it began, and once more where the card opens while it runs.
- **Page by page with compact limits, `skip_first_events` or `latest_first`,** › shows the rest of the page
  before it turns to the next.
- **The [to-do sidebar](/features/todos#the-sidebar)** opens by itself only where the columns keep their room
  beside it.

:::

**→ [Agenda in the configuration reference](/reference/configuration#agenda)** — every option of the four.
