# Choose a Layout

The card draws your events in four layouts, and to-do lists in a fifth. Year shows only what takes a day or longer. `view` says which one it opens
in, and the [layout switcher](/features/header-toolbar#switching-between-layouts) lets anyone at the dashboard
change it.

## 🗺️ The Layouts

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
view: time_grid
toolbar:
  show: true
```

| Layout                        | `view`      | Good for                                                | Its modes                                                                                          |
| ----------------------------- | ----------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [Agenda](/features/agenda)    | `agenda`    | What is coming, day after day                           | [List](/features/list-view), [Day Cards](/features/column-view), [Summary](/features/summary-view) |
| [Grid](/features/grid-view)   | `time_grid` | The hours: how long things take, and when there is time | Day, Several Days                                                                                  |
| [Month](/features/month-view) | `month`     | Weeks at a glance, as on a wall calendar                | Full Month, Weeks, Day List                                                                        |
| [Year](/features/year-view)   | `year`      | Trips, birthdays and holidays over twelve months        | Planner, Month Columns, Dates                                                                      |
| [To-do](/features/todos)      | `todos`     | What there is to do, on a card with to-do lists         | -                                                                                                  |

**Which one for what?**

- **A phone:** Agenda as a List, or Month, which draws a small month with the chosen day under it.
- **A wall tablet:** Grid or Day Cards for the week, a [Column List](/features/column-list) for a lot to read, Month for planning.
- **A small card on a dashboard:** a Summary, with [full size](/features/actions#opening-the-card-full-size) a
  tap away.

A mode is a way to draw a layout. Set it in the layout's block, and viewers change it with the
[mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn):

```yaml
view: agenda
agenda:
  mode: day_cards
```

On a card too narrow or too low for what is asked, the card draws what fits: Day Cards and Grid turn into a List,
and Full Month into the small month. Year opens a narrow card in its list of dates, and its Planner
[scrolls sideways](/features/year-view#on-a-narrow-card) there for whoever picks it.

## 🧱 Per-View Options

A line at the top level counts for every layout. One in a layout's block, `agenda:`, `time_grid:`, `month:` or
`year:`, counts for that layout, and one in a mode's block inside it for that mode. **The nearest line wins:**

```yaml
event_font_size: 15px # every layout
agenda:
  show_location: true
  day_cards:
    show_location: false # Day Cards alone
time_grid:
  event_font_size: 12px # Grid alone
```

Where nobody wrote a line, a layout has a default. Most are the same everywhere. A few differ:
[Day Cards](/features/column-view) show empty days,
[Grid](/features/grid-view#options-that-start-from-a-different-default) has smaller text and tinted events, and
[Month](/features/month-view#options-that-start-from-a-different-default) smaller dates.

Some options are for the whole card and do nothing in a block, such as `profiles`, `start_date`, the actions and
`toolbar`. The [reference](/reference/configuration#for-the-whole-card-alone) lists them.

In the [visual editor](/features/editor#options-for-the-selected-view), **Layout Defaults** holds the values for
every layout, and each layout's row its own.

### Showing a Different Number of Days in Each Layout

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.anna
start_date: start_of_week
days_to_show: 7
agenda:
  list:
    days_to_show: 14
time_grid:
  days_to_show: 5
toolbar:
  show: true
```

Here the List looks two weeks ahead, Day Cards show the week and Grid five days of it. The card loads the longest
once, so switching among them loads nothing. Year loads its own when somebody opens it. Month counts in [weeks](/features/month-view#weeks) and Year in
months. The arrows turn by the days on screen.

::: details When a Layout Shows Another Number

- **A narrow card** shows fewer days in Day Cards and Grid. Where they turn into a List, it shows the List's own
  number.
- **A viewer** can ask for more or fewer in the mode button's menu, on that device alone.
- **`hide_when_empty`** goes by the days of the layout on screen.

:::

**→ [How the YAML Is Laid Out](/reference/configuration#how-the-yaml-is-laid-out)**, in the configuration
reference, and [Agenda](/features/agenda), [Grid](/features/grid-view), [Month](/features/month-view) and
[Year](/features/year-view).
