# Theming & Card-Mod

The card takes its colors from your Home Assistant theme. To change more, try these in order:

1. **An option.** The card has its own for colors, fonts and spacing, from
   [Heights, Spacing & Colors](/reference/configuration#heights-spacing-colors) on in the reference.
2. **Your theme,** which changes [every card at once](#colors-from-your-theme).
3. **[card-mod](https://github.com/thomasloven/lovelace-card-mod),** a plugin you install separately, which lets a card's YAML
   carry CSS. [UI eXtension (UIX)](https://uix.lf.technology/) reads the same lines. Copy one of the
   [recipes](#card-mod-examples), or write your own with the [class names](/features/class-names).

## 🖌️ Colors From Your Theme

Change one of these in your theme, and every card that has no color of its own there follows:

| Theme Variable                                         | What It Colors                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--primary-color`                                      | The accent: event bars and tints of the first profile without a color (each further one gets another of the theme's colors, such as `--red-color`), today's tile, week numbers and their line, buttons under the pointer, focus rings, and **Save** and links in the event popover |
| `--primary-text-color`                                 | The title, the dates, and event titles outside Grid. Faintly, Grid's weekend and the lines under headers                                                                                                                                                                           |
| `--secondary-text-color`                               | An event's time, place, description and weather outside Grid; the hours beside Grid; the line between a List's days                                                                                                                                                                |
| `--text-primary-color`                                 | Today's number on Month's filled [tile](/features/layout-appearance#the-date-tile)                                                                                                                                                                                                 |
| `--divider-color`                                      | The lines of Grid and Month                                                                                                                                                                                                                                                        |
| `--ha-card-background`, then `--card-background-color` | The card's background, and the calendar filter's menu                                                                                                                                                                                                                              |
| `--primary-background-color`                           | Behind what stays in place while events scroll under it, where the card is see-through, and the selected layout in the switcher                                                                                                                                                    |
| `--ha-card-border-radius`                              | The corners of an event's box in a List and Day Cards, at half the card's                                                                                                                                                                                                          |
| `--error-color`                                        | Errors on the card, and a calendar that [failed to load](/features/performance#when-a-calendar-fails-to-load)                                                                                                                                                                      |

Grid writes an event's text [in its calendar's color](/features/event-content#event-text-in-calendar-colors) instead.

For one card alone, set its option, such as `accent_color`. A fixed color there no longer follows the theme; another
`var(--…)` follows that variable.

### Date Colors From Your Theme

Three properties color the dates of every card without `weekday_color`, `day_color` and `month_color`. In a theme's YAML they
have no leading dashes:

```yaml
my_theme:
  calendar-card-color-weekday: '#5c6bc0'
  calendar-card-color-day: '#3949ab'
  calendar-card-color-month: '#7986cb'
```

| Custom Property                 | Default                     | What It Colors                                                                    |
| ------------------------------- | --------------------------- | --------------------------------------------------------------------------------- |
| `--calendar-card-color-weekday` | `var(--primary-text-color)` | The weekday name: in a date, above a month's columns, and over a month's day list |
| `--calendar-card-color-day`     | `var(--primary-text-color)` | The day number                                                                    |
| `--calendar-card-color-month`   | `var(--primary-text-color)` | The month name: in a date, and beside a month's 1st                               |

A card's own option wins, and so do the colors for weekends and for today. The sizes of a date can't be set in a theme.

## 🌦️ Weather Custom Properties

They do what the options under `weather → date` and `weather → event` do, for a rule of your own:

| Custom Property                           | Default                       | Affects                                                     |
| ----------------------------------------- | ----------------------------- | ----------------------------------------------------------- |
| `--calendar-card-weather-date-icon-size`  | `14px`                        | Weather icon in the day header                              |
| `--calendar-card-weather-date-font-size`  | `12px`                        | Weather temperature and UV text in the day header           |
| `--calendar-card-weather-date-color`      | `var(--primary-text-color)`   | Weather text in the day header                              |
| `--calendar-card-weather-event-icon-size` | `14px`                        | Weather icon in an event row                                |
| `--calendar-card-weather-event-font-size` | `12px`                        | Weather temperature, UV, and condition text in an event row |
| `--calendar-card-weather-event-color`     | `var(--secondary-text-color)` | Weather icon and text in an event row                       |

Set them on `.event` for the weather beside an event, and on `.content-container` for a day's. A theme reaches only the last, and only without
`weather → event → color`. A rule on `ha-card` needs `!important`, as do the event's color where events are in their
calendar's color, as in Grid, and its sizes with a [`text_scale`](/features/core-settings#scaling-one-calendars-text):

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
weather_entity: weather.home
agenda:
  weather:
    position: both
card_mod:
  style: |
    .event {
      --calendar-card-weather-event-color: var(--primary-color) !important;
      --calendar-card-weather-event-font-size: 13px;
    }
```

## ☑️ To-do Colors

[To-dos](/features/todos) follow the theme too. These change more, in a theme or with card-mod:

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
  - todo_lists:
      - todo.chores
card_mod:
  style: |
    ha-card {
      --calendar-card-todo-overdue: var(--error-color);
    }
```

| Custom Property                       | Default                                                   | Affects                                                                                                                                         |
| ------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `--calendar-card-todo-overdue`        | Home Assistant's `--warning-color`, mixed toward the text | The overdue word, count and headings, an overdue to-do's title on calendar days, the sidebar button's dot, and the hover on what is drawn in it |
| `--calendar-card-todo-completed-ink`  | `--secondary-text-color` at 60%                           | A completed to-do's title in every row: the sidebar, the To-do view, calendar days, a month's line and Grid                                     |
| `--calendar-card-todo-marker`         | a light wash of `--secondary-text-color`                  | The background of an open to-do's pill or marker in Grid                                                                                        |
| `--calendar-card-todo-priority-color` | a blue mixed toward `--primary-text-color`                | A to-do's [priority](/features/todos#assignees-priority) marks                                                                                  |
| `--calendar-card-day-line-color`      | `--primary-text-color` at 20%                             | The [day line](/features/todos#the-day-line) through List and Day Cards days                                                                    |

- **A list's own color** is its `color` under its profile. A theme can't replace it.
- **Circles** are a little darker than that on a light theme and lighter on a dark one, so that they can be seen. The overdue
  color too, unless you set it.
- **A color the card can't read,** such as an `oklch()` or a see-through one, is drawn as you wrote it. So is a circle in a
  browser without `color-mix()`, where what is overdue has the text color and the day line is a see-through gray.

## 🕒 Past Event Opacity

[`past_event_opacity`](/features/event-content#past-events-display) says how strongly finished events are drawn. For card-mod
it is `--calendar-card-past-event-opacity`, from 0 to 1, on `ha-card`:

```yaml
card_mod:
  style: |
    ha-card {
      --calendar-card-past-event-opacity: 0.8 !important;
    }
```

A theme doesn't reach it. That one line reaches every layout but Year's Planner and Month Columns, which fade by
themselves. For one kind of event alone, write `opacity` on what is dimmed:

| Selector                                                                                  | What it dims                                                                                                                              |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `.past-event .event-content`                                                              | An event in a List, Day Cards and Grid, and in a small month's list. The notice of an empty day too, which `.empty-day-title` tells apart |
| `.grid-banner.past-event .grid-banner-title`, `.grid-banner.past-event .grid-banner-time` | All-day events in Grid, and Month's bars                                                                                                  |
| `.month-line.past-event > :not(.event-accent-bar)`                                        | Month's lines                                                                                                                             |
| `.month-line.past-event > .month-line-time`                                               | The time there, a little less unless you set a `time_color`. Write `opacity` with `!important` here                                       |

In Day Cards on a card with to-do lists, write `.past-event .event-content > *` for the first, with `!important`. Backgrounds and
bars aren't dimmed.

**→ [Events in the configuration reference](/reference/configuration#events)**

## 🎨 Card-Mod Examples

Copy a recipe into the card's YAML. It needs [card-mod](#theming-card-mod) or UIX installed. For rules of your own, see
[Class Names for Card-Mod](/features/class-names).

### Custom Title Styling

The title in the middle, bold and underlined:

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
title: Family Schedule
card_mod:
  style: |
    ha-card .header-container h1.card-header {
      width: 100%;
      text-align: center;
      font-weight: bold;
      border-bottom: 1px solid var(--primary-color);
      float: none !important; /* Override the default float:left */
    }
```

With the [toolbar](/features/header-toolbar) on, the title is the small line over the month, and stands in the middle of the
room beside the arrows. The month has `title_font_size` and `title_color` then; for more, style `.toolbar-month`.

### Highlight Today's Events

Larger, bold titles in the accent color, and wider bars that pulse. It reaches a List, Day Cards and Grid's hours. To shade
today instead, Grid and Month have [an option](/features/grid-view#shading-the-weekend):

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
card_mod:
  style: |
    /* Make today's events stand out */
    .day-table.today .event-title,
    .day-column.today .event-title,
    .grid-day-body.today .event-title {
      font-size: 16px !important;     /* Larger text */
      font-weight: bold !important;   /* Bold text */
      color: var(--accent-color) !important; /* Use theme accent color */
    }

    /* Widen today's accent bars; the text keeps its distance from them */
    .day-table.today .event,
    .day-column.today .event,
    .grid-day-body.today .event {
      --calendar-card-line-width-vertical: 4px;
    }

    /* ...and pulse their color */
    .day-table.today .event-accent-bar,
    .day-column.today .event-accent-bar,
    .grid-day-body.today .event-accent-bar {
      animation: todayPulse 3s infinite alternate;
    }

    @keyframes todayPulse {
      from { border-inline-start-color: var(--accent-color); }
      to { border-inline-start-color: var(--primary-color); }
    }
```

### Highlight Tomorrow's Events

The same for tomorrow, in a List and Day Cards. In Grid only tomorrow's date can be selected:

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
card_mod:
  style: |
    /* Make tomorrow's events stand out */
    .day-table.tomorrow .event-title,
    .day-column.tomorrow .event-title {
      font-size: 16px !important;     /* Larger text */
      font-weight: bold !important;   /* Bold text */
      color: var(--accent-color) !important; /* Use theme accent color */
    }
```

### Shade Weekend Days

For a List and Day Cards. Which days are the weekend follows the
[country set in Home Assistant](/features/filtering#showing-a-calendar-on-weekdays-only):

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
card_mod:
  style: |
    .day-table.weekend,
    .day-column.weekend {
      background: var(--secondary-background-color);
      border-radius: 8px;
    }
```

Without card-mod, `weekend_background_color` in the `agenda` block puts a round background behind
[a weekend's dates](/features/layout-appearance#date-column-customization) alone. Grid and Month shade the whole day by
themselves, with the same option in their own blocks: see
[Grid](/features/grid-view#shading-the-weekend) and [Month](/features/month-view#shading-the-weekend-today).

### Frameless Calendar Integration

Without border, corners, shadow and background, the calendar stands straight on the dashboard, or inside another card. Check that
the text can be read on what is behind it:

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
card_mod:
  style: |
    ha-card {
      border-radius: 0;
      border: none;
      box-shadow: none;
      background: transparent !important;
    }
```

### Move Time Into the Same Row as the Event Title

This needs no card-mod. [`time_position`](/features/event-content#time-beside-the-title) does it:

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
time_position: title
```

**→ [Heights, Spacing & Colors in the configuration reference](/reference/configuration#heights-spacing-colors)** — the card's own color, font and spacing options.
