# Agenda

Agenda reads your days in order: what is on, one day after another. It is the layout the card opens in
unless you say otherwise, and it draws those days in three ways.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_1_basic_native.png" alt="A list card: three days, each date in a column on the left with its events beside it" width="600"><br>

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
view: agenda
agenda:
  mode: list
```

## 🗂️ List, Day Cards & Summary

The three show the same days, and differ in how much of each event they show.

| Mode                               | `mode`      | Good for                                                               |
| ---------------------------------- | ----------- | ---------------------------------------------------------------------- |
| [List](/features/list-view)        | `list`      | Everything about each event, day under day, on a card of any width     |
| [Day Cards](/features/column-view) | `day_cards` | Days side by side, to compare them across the week                     |
| [Summary](/features/summary-view)  | `summary`   | Each day in a line or a few: a small card, or a glance from a distance |

| Option           | Type   | Default | Description                                                                            |
| ---------------- | ------ | ------- | -------------------------------------------------------------------------------------- |
| `agenda → mode`  | string | `list`  | The one Agenda opens in                                                                |
| `agenda → modes` | list   | all     | The ones viewers can pick. Where the list leaves `mode` out, Agenda opens in its first |

Viewers change it with the [mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn) beside
the arrows, and each device remembers. In the visual editor both are under **Modes**, on Agenda's
**How It Opens**. **Opens In** has [List in Columns](/features/list-view#list-in-columns) as well: a List
whose days run in columns, which `list → columns` says in YAML.

To offer the List alone:

```yaml
agenda:
  modes: [list]
```

## 🎛️ Values for One Mode

A line in `agenda:` counts for all three modes, one in a mode's own block for that mode alone, and the
nearer one wins:

```yaml
agenda:
  days_to_show: 7 # List, Day Cards and Summary
  show_location: true
  day_cards:
    show_location: false # Day Cards are narrow
    event_font_size: 12px
```

In the visual editor, the bar at the top of each of Agenda's pages says what you are editing: **All of
Agenda**, or one mode.

What a mode has no use for does nothing there and counts again in the others, such as a location in a
Summary. [What Each Layout Leaves Out](/reference/configuration#what-each-layout-leaves-out) lists them.

## 👥 A Place for Each Person

With `lanes: true`, a List gives each [profile](/features/people) a column beside the dates, and Day Cards
give each a row across the days. See [Calendar Lanes](/features/lanes).

```yaml
agenda:
  lanes: true
```

## 📱 On Narrow & Low Cards

Agenda changes how it is drawn where a card has no room for what you chose.

- **Day Cards show fewer days** where not all fit, and turn into a List below the fewest; see
  [Showing Fewer Days on Narrow Cards](/features/column-view#showing-fewer-columns-on-narrow-cards).
- **They turn into a List on a very low card** too, such as one with few rows on a Sections dashboard.
- **To open a phone in another mode** than the wall, use [`narrow`](/features/header-toolbar#starting-another-way-on-a-narrow-card).

**→ [Agenda in the configuration reference](/reference/configuration#agenda)** — every option of the three.
