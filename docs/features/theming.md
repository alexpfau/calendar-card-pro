# Theming & Card-Mod

Calendar Card Pro takes its colors from your Home Assistant theme, and you can restyle it further.
Try these in order, and stop at the first one that does what you need:

1. **A built-in option.** The card has its own color, font and spacing options, listed from
   [Heights, Spacing & Colors](/reference/configuration#heights-spacing-colors) on in the configuration reference.
2. **A theme variable**, which restyles every card whose options still name it, as the defaults
   do; see [Colors From Your Theme](#colors-from-your-theme).
3. **[card-mod](https://github.com/thomasloven/lovelace-card-mod)**, for anything else. It is a
   styling plugin, not a card, installed separately, and it lets a card's YAML carry CSS. Every
   CSS recipe under [Card-Mod Examples](#card-mod-examples) needs it, or
   [UI eXtension (UIX)](https://uix.lf.technology/), an integration that grew out of card-mod and
   reads the same `card_mod:` YAML, so the recipes work unchanged under either. UIX also accepts
   them under `uix:`.

## 🖌️ Colors From Your Theme

An unstyled card takes its colors from these theme variables, so changing one in your theme
recolors every card that has not given that color a value of its own:

| Theme Variable                                         | What It Colors by Default                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--primary-color`                                      | The accent bar and tint of every calendar whose profile takes the card's accent as its [Automatic color](/features/people#name-color-avatar), and the card's ripple and the wash on the card's own controls, a day that adds and a toolbar control under the pointer, all through `accent_color`; the today tile, the week-number pill and the week separator, through `today_indicator_color`; every focus ring on the card, mixed 40% into the text color, through `accent_color`; the event popover's and the search panel's accent: Save, a chosen weekday, links, focus rings and a button's wash, darkened or lightened only as far as text and rings need to read on the glass |
| `--primary-text-color`                                 | The title, the dates and week numbers; the line on a card holding no calendar or list yet that says where to choose one; the rest of every focus ring on the card; a popover's field under the pointer; event titles outside grid view; grid view's weekend tint, at 4%; at 18%, the rule under a header: under grid view's dates, month view's weekday names and, where it is drawn, a column's day header                                                                                                                                                                                                                                                                           |
| `--secondary-text-color`                               | Outside grid view, an event's time, location, description, progress bar and weather badge; list view's `day_separator_color`; grid view's axis labels                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `--text-primary-color`                                 | Today's number on a month's filled [date tile](/features/layout-appearance#the-date-tile): the wide month's, and a narrow month's while today is the selected day                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `--divider-color`                                      | At 75%, grid view's hour lines, day separators and the rule under the all-day band, and month view's rules between its weeks and days                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `--ha-card-background`, then `--card-background-color` | The card's background, `background_color`; the calendar filter's menu                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `--primary-background-color`                           | Behind the calendar filter's menu, the layout switcher's selected view and the dates, names and hours that stay in place while the events scroll under them, and the card opened full size, where the card background is see-through, so nothing shows through them                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `--ha-card-border-radius`                              | The rounded corners of an event's box in list and column view, at half the card's radius                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `--error-color`                                        | The card's error message, the line naming a calendar that [failed to load](/features/performance#when-a-calendar-fails-to-load), and in the event popover the red of Delete's answers and of its error line, darkened or lightened only as far as it needs to read on the popover's gray buttons                                                                                                                                                                                                                                                                                                                                                                                      |

Grid view colors an event's text from its calendar instead; see
[Event Text in Calendar Colors](/features/event-content#event-text-in-calendar-colors).

To change a color on one card only, set its option. Most of these colors reach the card through
an option whose default names the variable, such as `accent_color: var(--primary-color, #03a9f4)`,
so the theme decides them for as long as the option's value names the variable. A fixed color
such as `#e67c73` stops following the theme, and another `var(--…)` follows that variable
instead.

### Date Colors From Your Theme

Three of the card's own properties color the date in every layout. A theme can set them for every
card that leaves `weekday_color`, `day_color` and `month_color` unset; in the theme's YAML they are
written without the leading dashes:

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

- A card's own option wins over the theme, and so does any color a day draws in on its own: a
  weekend's or today's from `weekend_*_color` and `today_*_color`, today's
  [date tile](/features/layout-appearance#the-date-tile), and a narrow month's weekend and today
  numbers.
- The date's sizes are not theme properties. `weekday_font_size`, `day_font_size` and
  `month_font_size` also size the date column and the headers, so the card always writes them
  itself; a [card-mod](#card-mod-examples) rule on the parts can still change them.

## 🌦️ Weather Custom Properties

The weather badges read six custom properties, which mirror a layout's `weather → date` and
`weather → event` options:

| Custom Property                           | Default                       | Affects                                                     |
| ----------------------------------------- | ----------------------------- | ----------------------------------------------------------- |
| `--calendar-card-weather-date-icon-size`  | `14px`                        | Weather icon in the day header                              |
| `--calendar-card-weather-date-font-size`  | `12px`                        | Weather temperature and UV text in the day header           |
| `--calendar-card-weather-date-color`      | `var(--primary-text-color)`   | Weather text in the day header                              |
| `--calendar-card-weather-event-icon-size` | `14px`                        | Weather icon in an event row                                |
| `--calendar-card-weather-event-font-size` | `12px`                        | Weather temperature, UV, and condition text in an event row |
| `--calendar-card-weather-event-color`     | `var(--secondary-text-color)` | Weather icon and text in an event row                       |

Set them one level below `ha-card`, where each replaces the inherited value for every badge
inside: on `.event` for the badge in an event, on `.content-container` for the one in a day's
header. The card writes the first five on `ha-card` itself, from the options or the defaults
above, so a theme does not replace them there and a card-mod rule on `ha-card` needs
`!important`. `--calendar-card-weather-event-color` is written
only once `weather → event → color` is set.

In grid view, and wherever `event_color` is `accent`, each event writes
`--calendar-card-weather-event-color` on itself too, so the color below needs `!important`.
A calendar with a [`text_scale`](/features/core-settings#scaling-one-calendars-text) writes the
two event sizes on its own events the same way, so a size set on `.event` needs it there too:

```yaml
type: custom:calendar-card-pro
profiles:
  - calendars:
      - calendar.family
weather_entity: weather.home
list:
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

[To-dos](/features/todos) take their colors from the theme too, so a card with lists matches the
dashboard without a line of styling. Four custom properties let a theme or card-mod change them:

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
| `--calendar-card-todo-completed-ink`  | `--secondary-text-color` at 60%                           | A completed to-do's title in every row: the sidebar, the To-do view, calendar days, a month's line and grid view                                |
| `--calendar-card-todo-marker`         | a light wash of `--secondary-text-color`                  | The background of an open to-do's pill or marker in grid view                                                                                   |
| `--calendar-card-todo-priority-color` | a blue mixed toward `--primary-text-color`                | A to-do's [priority](/features/todos#assignees-priority) marks                                                                                  |
| `--calendar-card-day-line-color`      | `--primary-text-color` at 20%                             | The [day line](/features/todos#the-day-line) through List and Columns days                                                                      |

- A list's own color, on its circles, dots and heading, is `color` on the list, else one from the
  card's palette. The card writes it on each to-do, so a theme cannot replace it; set it per list
  under its profile's `todo_lists`.
- A list's circles hold 3:1 against what they are drawn on in Home Assistant's default light and
  dark themes: the card, the dashboard under a transparent card, the sidebar's tint, the weekend
  shading of Grid and Month and Grid's marker wash, a popover's glass, and any wash in another
  color. While the pointer is on a circle or its row, or presses it, both light up in the list's
  own color, and there a circle holds 2:1, since 3:1 would take a tint too faint to show the
  list's color. On the glass of a popover or the Day Panel, each circle stands on a small
  solid backing in the glass's own color over the card, so what shows through the glass does not
  lower it. To hold it in both themes they draw a list's color mixed toward `--primary-text-color`
  by as much as the color needs, which darkens it on a light theme and lightens it on a dark one.
  A color the card cannot read, such as one in `oklch()`, or a translucent one, is used as
  written, and so is every color in a browser without `color-mix()`.
- The overdue color is mixed toward the theme's text color, so it stays readable on light and dark
  themes alike. A color you set is used as written.
- In a browser without `color-mix()`, the overdue words and list headings fall back to the text
  color, and the day line to a translucent gray.
- The day line's default is light on purpose, about 1.5:1 against the light card and 1.7:1 against
  the dark one: it groups a day without claiming a meaning. The date on top, the gap and the line's
  break carry the day; the bars and circles carry what each row is.

## 🕒 Past Event Opacity

[`past_event_opacity`](/features/event-content#past-events-display) dims a finished event's
content, shared or per view, from 0 to 100 percent. The card writes it on `ha-card` as
`--calendar-card-past-event-opacity`, a **0-1 alpha**, default `0.6`, which every rule that
dims a finished event reads:

| Selector                                                                                  | Dims                                                          |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `.past-event .event-content`                                                              | an event in List, Columns and Grid, and in a month's day list |
| `.grid-banner.past-event .grid-banner-title`, `.grid-banner.past-event .grid-banner-time` | Grid's banners and Month's bars                               |
| `.month-line.past-event > :not(.event-accent-bar)`                                        | Month's lines                                                 |
| `.month-line.past-event > .month-line-time`                                               | a Month line's time, by its own rule (below)                  |

- Backgrounds and accent bars do not dim, and `.past-event` stays on a finished event even at
  `100`.
- A Month line's time in the default `time_color` reads
  `min(1, var(--calendar-card-past-event-opacity) / 0.7)`, so it dims less than its title, and
  `/ 0.68` on a day the weekend or today shading tints, where the line also carries `.on-tint`.
  With a `time_color` set, the line carries `.own-time-color` and its time reads
  `var(--calendar-card-past-event-opacity)` as the title does, so setting the property on a line
  or its time reaches the time too.
- `100` turns off the card's own dimming only: colors and badge fills keep their own
  translucency, so it is no contrast guarantee. `0` makes the content transparent without
  hiding the event.

A theme value alone does not replace the property. To override it from card-mod, set it on
`ha-card` with `!important`:

```yaml
card_mod:
  style: |
    ha-card {
      --calendar-card-past-event-opacity: 0.8 !important;
    }
```

Setting the property is the one change that reaches every layout. A rule that sets `opacity`
directly on one of the selectors above keeps working, but only for what that selector dims.

::: details Finished Empty Days
In list and column view, an empty day's notice carries `.past-event` too once its own local date
has ended, and dims through the same `.event-content` rule as a finished event. A rule written
for finished events therefore reaches past notices as well; to treat them differently, add
`.empty-day-title` to the selector.
:::

**→ [Events in the configuration reference](/reference/configuration#events)**

## 🎨 Card-Mod Examples

Each CSS recipe goes under `card_mod:` in the card's YAML and needs [card-mod](#theming-card-mod),
or UIX, installed; the last section uses a built-in option instead. The first five sections list the
classes to select, and the rest are recipes to copy.
Where the card writes a value inline from one of its options, on `ha-card` or on the element it
colors, a card-mod rule for the same property needs `!important` to win.

### Day Container Classes

Every recipe below selects a **day container**, the element wrapping one day's events.
Which element that is depends on the active view, so a rule written for one view does
nothing in the others unless each container is named:

| View                            | Day container                        | Emitted by                                                      |
| ------------------------------- | ------------------------------------ | --------------------------------------------------------------- |
| List                            | `.day-table`                         | the table holding that day's rows                               |
| [Column](/features/column-view) | `.day-column`                        | the grid cell holding that day's column                         |
| [Grid](/features/grid-view)     | `.grid-day-header`, `.grid-day-body` | the day's cell in the date row, and its column on the time axis |
| [Month](/features/month-view)   | `.month-day`                         | the day's cell in its week                                      |

The containers carry the same state classes, so the state half of a selector is portable
even though the container name is not. Grid's day body carries only three of them, and a month's
day four:

| Class        | Applied when             | In grid view    | In month view |
| ------------ | ------------------------ | --------------- | ------------- |
| `today`      | the day is today         | header and body | yes           |
| `tomorrow`   | the day is tomorrow      | header only     | yes           |
| `past-day`   | the day is before today  | header and body | yes           |
| `future-day` | the day is not today     | header only     | no            |
| `weekend`    | the day is a weekend day | header and body | yes           |

`future-day` is on past days too, as it always has been; select the days after today with
`.future-day:not(.past-day)`.

In column view, `.column-grid`, which holds the day columns, carries `data-pinned` while each
`.column-day-header` stays at the top of a scrolling events area, painted in the card's
background.

In list view, `weekend` is also on the date cell, `.date-column.weekend`, as a hook for your own
rules. The `.weekday`, `.day` and `.month` inside it take their colors and sizes from the
stylesheet, so a card-mod rule there needs no `!important`, only a selector more specific than the
card's own `.day`, such as `.date-column .day`. The exceptions are what a day's own options write
on the part itself: `weekend_weekday_color`, `weekend_day_color` and `weekend_month_color` once
set, and the size, weight and opacity that
[today's and past days' own options](/features/layout-appearance#today-past-days) set. A rule
changing one of those needs `!important`.
Card-mod can add what the options do not, such as italic past days:

```yaml
card_mod:
  style: |
    .past-day .weekday, .past-day .day, .past-day .month,
    .month-day.past-day + .month-date { font-style: italic; }
```

::: tip Name Every View's Container
Selector lists cost nothing and survive a later change of view, including one made with the
layout switcher:

```css
.day-table.today .event-title,
.day-column.today .event-title,
.grid-day-body.today .event-title { ... }
```

Most event-level classes are shared by every view, so usually only the day container
needs repeating. They are listed under [Card & Event Classes](#card-event-classes), grid view's
own under [Grid View Classes](#grid-view-classes), and month view's, whose day cells hold none of
its events, under [Month View Classes](#month-view-classes).
:::

### Card & Event Classes

The card root, `.calendar-card-pro`, names the view being drawn, and follows the
[layout switcher](/features/header-toolbar#switching-between-layouts) while the card is on
screen. List view has no class of its own; select it as
`.calendar-card-pro:not(.column-view):not(.grid-view):not(.month-view)`.

| Class         | Applied when                                                   |
| ------------- | -------------------------------------------------------------- |
| `column-view` | [column view](/features/column-view) is the layout being drawn |
| `grid-view`   | [grid view](/features/grid-view) is the layout being drawn     |
| `month-view`  | [month view](/features/month-view) is the layout being drawn   |

Every event carries `.event`, plus `past-event` once it has finished. In list and column view,
and in a month's list of one day, it also carries its place in the day; grid view's events, and
a month's bars and lines, carry none of these:

| Class          | Applied when                        |
| -------------- | ----------------------------------- |
| `event-first`  | the event is the first of its day   |
| `event-middle` | the event is neither first nor last |
| `event-last`   | the event is the last of its day    |

::: warning A Lone Event Is Both First And Last
A day with a single event gets `event-first` **and** `event-last` together, so a rule written
for `.event-first` alone also hits every single-event day. Use `.event-first:not(.event-last)`
when you mean "first of several".
:::

While [`event_gap`](/features/layout-appearance#gaps-between-events) is above zero, list and
column view, and a month's list of one day, draw two more classes; style events that stand apart
through `with-event-gap`. A negative length counts as no gap:

| Class            | Applied to                                                                                           | When                      |
| ---------------- | ---------------------------------------------------------------------------------------------------- | ------------------------- |
| `with-event-gap` | `.day-table` in list view, `.column-events` in column view, `.month-day-table` in a month's day list | `event_gap` is above zero |
| `event-gap-row`  | the empty row list view and a month's day list draw between two events, hidden from screen readers   | `event_gap` is above zero |

A few more classes mark something the card draws only some of the time:

| Class               | Carried by                                                                                           | Applied when                                                                                                                                                                                                 |
| ------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `today-tile`        | today's day number, `.day`                                                                           | `today_indicator` is `tile`, the default                                                                                                                                                                     |
| `with-today-tile`   | every day's `.column-date-content`, in column and grid view                                          | `today_indicator` is `tile`                                                                                                                                                                                  |
| `event-now`         | `td.event` in list view and a month's day list, `.event` in column view, `.month-line` in month view | the event is under way, shorter than a full day, and `show_now_indicator` is on                                                                                                                              |
| `event-interactive` | `.event` in column, grid and month view, `.event-button` in list view and a month's day list         | events have a tap or hold action of their own, as they do by default (`event_tap_action: details`)                                                                                                           |
| `event-tappable`    | `td.event` in list view and a month's day list                                                       | events have a tap or hold action of their own, as they do by default (`event_tap_action: details`)                                                                                                           |
| `event-text-scaled` | `.event` in every view                                                                               | its calendar has a [`text_scale`](/features/core-settings#scaling-one-calendars-text) other than 1                                                                                                           |
| `count-up`          | `.time-countdown` in every view                                                                      | it reads how long ago a finished event ended, [counting up](/features/event-content#counting-up-from-past-events)                                                                                            |
| `time-left`         | `.time-countdown` in list, column and grid view                                                      | it reads how long an event under way has [left](/features/event-content#time-left-on-a-running-event). In list view, where the progress bar follows it on the time row, the two share a `.time-left-run` box |
| `time-beside-title` | `.event-content` in list and column view, and in a month's day list                                  | `time_position` is `title`, always in a month, and the event has a time or a countdown, which then sits in `.title-aside` after `.summary` in `.summary-row`                                                 |
| `title-wrap`        | `.summary-row`, with `time-beside-title`                                                             | the title wraps beside the time: no `title_max_lines: 1` or `scroll_long_titles`. `.summary` ends in `.title-room`, kept for the time                                                                        |
| `title-capped`      | `.summary-row`, with `title-wrap`                                                                    | `title_max_lines` is two or more                                                                                                                                                                             |
| `fetch-error`       | the line below the events naming a calendar that failed                                              | a calendar [fails to load](/features/performance#when-a-calendar-fails-to-load)                                                                                                                              |
| `calendar-waiting`  | the line below the events naming the calendars a load still waits for, with `shown` once in view     | a calendar has not answered within 2 seconds of the card asking for its events; hidden, and no part of the layout, before that                                                                               |
| `page-pending`      | `.content-container`                                                                                 | the days on screen wait for another page's events, dimmed to 50%                                                                                                                                             |

Inside the card and its events, these parts have selectors of their own:

| Part                                                                               | Selector                                                                                                                                                                                                                                                          | To restyle it                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accent bar                                                                         | `.event-accent-bar`, the first child of the event in list, column, grid and month view; all-day banners, a month's bars among them, and grid's `+N` block have none                                                                                               | Style it through `.event-accent-bar`. Its color, `--calendar-card-event-accent-bar-color`, is its calendar's, written on each event itself, so overriding it on `.event` needs `!important`. Its width, `--calendar-card-line-width-vertical`, comes from [`vertical_line_width`](/features/layout-appearance#visual-styling-colors), which also decides how far the text keeps from the bar; `vertical_line_width: 0px` hides it |
| [Date tile](/features/layout-appearance#the-date-tile)                             | today's `.day`, painted from `--calendar-card-today-indicator-color`, which the card writes on `ha-card` from `today_indicator_color`                                                                                                                             | Its digits are colored inline on the `.day` itself, so change them with `today_day_color`, or in card-mod with `!important`. The week-number pills take the same wash and digit color unless `week_number_background_color` or `week_number_color` is set                                                                                                                                                                         |
| ["Now" in a running event](/features/event-content#the-now-indicator)              | `.now-time` in `.time`, with the word "Now" in `.now-indicator`; its color, `--calendar-card-now-ink`, is mixed from `now_color` and declared on `.event-now` itself                                                                                              | Set `now_color`, or in card-mod style `ha-card .event-now`; a value set on `ha-card` does not reach it. Grid view marks the present with its now line instead, and an event under way with `.grid-event-now`                                                                                                                                                                                                                      |
| [Tap target](/features/actions#tapping-an-event)                                   | in list view, a `.event-button` inside `td.event`                                                                                                                                                                                                                 | `.event-interactive` alone reaches every view, while `.event.event-interactive` misses list view and a month's day list                                                                                                                                                                                                                                                                                                           |
| Every calendar hidden by the filter                                                | `.calendars-hidden`, holding a `p` and `.calendars-hidden-show`                                                                                                                                                                                                   | It takes the place of the days, or of the rows in the Day Panel                                                                                                                                                                                                                                                                                                                                                                   |
| Failed calendars line                                                              | `.fetch-error`, one for each, holding `.fetch-error-icon`, `.fetch-error-text` and `.fetch-error-retry`                                                                                                                                                           | It is drawn in the theme's `--error-color`                                                                                                                                                                                                                                                                                                                                                                                        |
| [Month name on the rule](/features/layout-appearance#naming-the-month-on-its-rule) | with `month_separator_label` on, list view's `.month-separator-labeled`, holding `.month-separator-label`, the month's name, and `.month-separator-line`, the rule after it; the rule is that line's top border, no longer the `border-top` of `.month-separator` | `month_separator_label_color` and `month_separator_label_font_size`. The label's color is set on the element itself and its size comes from the card, so a card-mod rule changing either needs `!important`                                                                                                                                                                                                                       |
| Title, time & location                                                             | `.event-title`, `.time` and `.location`                                                                                                                                                                                                                           | Plain element classes with no state attached. A title in `event_color` takes it from the stylesheet, so a card-mod rule on `.event-title` changes it without `!important`; a calendar's own [`color`](/features/core-settings#available-options-for-entity-configuration-objects) is written on the title itself and needs it                                                                                                     |

::: details Restyling the Time Beside the Title
In a `.title-wrap` row the card measures `.title-aside`, sizes `.title-room` to it and places the
time over the room, marking the row `data-title-fit`. `data-title-cut` marks a title it cut at
`title_max_lines`. A theme that changes the time's size or spacing is measured with it; one that
moves `.title-aside` elsewhere leaves the room empty and can overlap the title.
:::

::: details Borders & Padding on an Event
The bar is not a border of `.event`: a rule that sets `border-left` or `border-inline-start` on
`.event` does not reach it, and `border-left: none` does not hide it. The bar sits inside the
event's start padding, which in list and column view is
`calc(12px + var(--calendar-card-line-width-vertical))`, so a card-mod rule that sets `padding` on
`.event` can run the text under the bar.
:::

### Grid View Classes

[Grid view](/features/grid-view) splits a day into the two containers above, and draws its
events, its now line and its tints with classes of their own:

| Class                  | Element                                                                                                                                                  | Also carries                                                                                                                                                   |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.grid-event`          | a timed event's block                                                                                                                                    | `.event`; `.past-event`; `.clipped-top` or `.clipped-bottom` where the event runs past the visible hours; `.grid-event-raised` while drawn over an earlier one |
| `.grid-banner`         | an all-day event, in the band above the time axis                                                                                                        | `.event`; `.past-event`; `.continues-before` or `.continues-after` where it runs past the visible days                                                         |
| `.grid-head`           | the rows above the all-day band: the week numbers and the day headers                                                                                    | `data-pinned` while it stays at the top of a scrolling events area; `data-pinned="alone"` while the band scrolls under it, painted in the card's background    |
| `.grid-allday-row`     | the all-day band's row: the band, its piece of each tint and day rule, and its two rules                                                                 | `data-pinned` while it stays under the head, painted in the card's background, `background_color` where set                                                    |
| `.grid-event-overflow` | the `+N` block standing in for events that did not fit                                                                                                   | `.event`, `.grid-event`                                                                                                                                        |
| `.grid-more`           | a day's "+N more" in the all-day band                                                                                                                    | —                                                                                                                                                              |
| `.grid-now-line`       | today's now line in its `.grid-day-body`, over the events; `.grid-now-dot` is its dot                                                                    | —                                                                                                                                                              |
| `.grid-now-pill`       | the current time on the hour axis, in `.grid-now-pill-track`, which lies over `.grid-axis`                                                               | —                                                                                                                                                              |
| `.grid-now-rail`       | the faint now line across every day, over events                                                                                                         | —                                                                                                                                                              |
| `.grid-weekend`        | the weekend tint behind a run of neighboring weekend days, unless [`weekend_background_color`](/features/grid-view#shading-the-weekend) is `transparent` | —                                                                                                                                                              |
| `.grid-today`          | today's tint behind today's column, once [`today_background_color`](/features/grid-view#shading-the-weekend) is set to a color                           | —                                                                                                                                                              |

The `+N` block is a `.grid-event` too, so `.grid-event:not(.grid-event-overflow)` selects real
events only. While the grid draws lanes, each event's block carries `data-lane` with its lane's
key: `profile:` and the profile's `id` for a profile's own lane, or the name a profile's `lane`
writes, so `.grid-event[data-lane="profile:anna"]` selects one lane's events. A banner can span several days, so it sits in the all-day band, in `.grid-allday-row`, rather than in any
day's `.grid-day-body`, and a day selector does not reach it; select it as `.grid-banner`.

`.grid-now-line` is the whole of today's now line, drawn over the events as a top border. While
the line is drawn, an event under way carries `.grid-event-now`. To recolor the now line, set
[`now_color`](/features/grid-view#the-now-line) rather than styling its classes, or the
parts will not match.

`.grid-weekend` and `.grid-today` are stripes of their own, hidden from screen readers. They run
from just under the date row through the all-day band and down the hours, behind the hour lines,
the now line and the events. A weekend stripe covers every weekend day in a run and the gap
between them, so it belongs to no single day; select one weekend day as `.grid-day-body.weekend`.
While today's tint is on, the weekend stripe breaks around today's column, which `.grid-today`
covers alone.

### Lane Classes

With [calendar lanes](/features/lanes) on, list view and column view draw a header for each lane
and a cell for each lane's part of a day:

| Class               | Element                                                                                                                         | Also carries                                                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.lane-header`      | a lane's header: over its column in list view, at the start of its row in column view                                           | `data-lane` with the lane's key; `--calendar-card-lane-accent`, the lane's accent color, which colors an icon label and fills its initials' circle |
| `.lane-label`       | the header's avatar, or where its profile shows none, its first calendar's picture, icon or text                                | —                                                                                                                                                  |
| `.lane-initial`     | the circle with the lane's initials, in the label's place where its profile shows no avatar and its calendars have no label     | —                                                                                                                                                  |
| `.lane-name`        | the header's name                                                                                                               | —                                                                                                                                                  |
| `.lane-cell`        | one lane's part of a day, holding that lane's events                                                                            | `data-lane` with the lane's key; `.lane-across` for a day's "No events" notice, drawn across every lane                                            |
| `.lane-matrix`      | list view's grid of the date column and a column per lane, holding `.lane-heads`, the row of headers, and a `.lane-day` per day | `.lane-matrix-scrolls` while the lanes scroll sideways, when the card carries `.lanes-scroll`                                                      |
| `.lane-week-number` | the first week's number in list view, in the row of headers over the dates, holding its `.week-number` pill                     | —                                                                                                                                                  |

A lane's key is `profile:` and the profile's `id` for a profile's own lane, or the name a
profile's `lane` writes, so `.lane-header[data-lane="profile:anna"]` and
`.lane-cell[data-lane="profile:anna"]` select one profile's lane. A
`.lane-day` carries the same `today`, `past-day` and `weekend` classes a list's `.day-table` does.
In column view the headers stand in the `.column-grid`, which carries `.with-lanes`.

### Month View Classes

[Month view](/features/month-view) draws its weeks, its days and its events with classes of its
own, in either form:

| Class                  | Element                                                                                                                                                                           | Also carries                                                                                                                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.month-container`     | the month: the weekday names and its six weeks                                                                                                                                    | `.month-narrow` in the [narrow form](/features/month-view#the-narrow-month), with `.with-week-numbers` while week numbers show                                                            |
| `.month-weekdays`      | the row of weekday names, one `.month-weekday` each                                                                                                                               | `.weekend` on a weekend day's name; `data-pinned` in the wide form while it stays at the top of a scrolling events area                                                                   |
| `.month-week`          | one week                                                                                                                                                                          | —                                                                                                                                                                                         |
| `.month-day`           | a day's cell: in the wide form an empty box behind its date and events, in the narrow form the day itself                                                                         | `.today`, `.tomorrow`, `.past-day`, `.weekend`; `.other-month` on a day of the month before or after, never with `month → start: week`; `.month-selected` on the narrow form's chosen day |
| `.month-date`          | the day's number, `.day`; in the wide form a month's 1st adds its name, `.month-date-month`                                                                                       | `.today-tile` on today's `.day`                                                                                                                                                           |
| `.month-week-number`   | a week's number                                                                                                                                                                   | `.current` on this week's, in the narrow form                                                                                                                                             |
| `.month-bar`           | an all-day event, or a timed one drawn across its days, on its days' lines                                                                                                        | grid view's banner classes: `.event`, `.grid-banner`, `.past-event`, `.continues-before`, `.continues-after`                                                                              |
| `.month-line`          | a timed event's line in its day, with `.month-line-label`, `.month-line-title` and `.month-line-time`                                                                             | `.event`, `.past-event`, `.event-now`                                                                                                                                                     |
| `.month-more`          | the "+N more" button on a day's last line                                                                                                                                         | —                                                                                                                                                                                         |
| `.month-narrow-marks`  | a narrow day's capsule, one `.month-narrow-mark` per event and to-do                                                                                                              | —                                                                                                                                                                                         |
| `.month-day-list`      | the chosen day's list under a narrow month: `.month-day-list-header` naming it in `.month-day-list-date`, then `.month-day-list-rows` holding its rows or `.month-day-list-empty` | its rows are list view's `td.event`, in `table.month-day-table`, as many as fit                                                                                                           |
| `.month-day-list-more` | the list's "+N more" button, after the rows that fit                                                                                                                              | —                                                                                                                                                                                         |

In the wide form a day's `.month-day` holds nothing: its date, bars and lines are drawn over it in
the week, so a day selector does not reach them. Reach the date as the cell's next sibling,
`.month-day.today + .month-date`, and select events by their own classes. In the narrow form the
date is inside the day, `.month-day.today .month-date`.

"+N more" opens the day in a panel of its own, a dialog outside the card, which card-mod on the
card does not reach.

### Header Toolbar Classes

The [header toolbar](/features/header-toolbar) adds `.has-toolbar` to
`.header-container` and draws one or two rows inside it, each a `.card-toolbar`: the actions
(`.toolbar-actions`), only while that row holds a control, then the month (`.toolbar-heading`).
The title, `h1.card-header`, moves into the month's row as a small label over the month, keeping
its element and classes. Select it as `.header-container h1.card-header`;
`.header-container > h1.card-header` misses it while the toolbar is drawn.

| Class                      | Element                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.card-toolbar`            | either row: `.toolbar-actions` for the actions, `.toolbar-heading` for the month, which also carries `.chips-shown` while the [calendar chips](/features/header-toolbar#showing-hiding-calendars) show, `.short-month` while the month takes its short form and `.large-controls` with [`toolbar.size: large`](/features/header-toolbar#larger-arrows-chips) |
| `.toolbar-start`           | the group at the start of the action row: the calendar filter's button, the add button and [your own buttons](/features/header-toolbar#your-own-buttons)                                                                                                                                                                                                     |
| `.toolbar-end`             | the group at the end of the action row: reset, refresh and search                                                                                                                                                                                                                                                                                            |
| `.toolbar-identity`        | the block at the start of the month's row: the title, then the month under it                                                                                                                                                                                                                                                                                |
| `.toolbar-month`           | the month heading; its words are `.toolbar-month-text`, the month's name in them `.toolbar-month-name`, inside `.toolbar-month-button` where it opens the date picker                                                                                                                                                                                        |
| `.toolbar-heading-end`     | the group at the end of the month's row, holding the date navigation                                                                                                                                                                                                                                                                                         |
| `.date-navigation`         | the group holding the previous, home and next buttons                                                                                                                                                                                                                                                                                                        |
| `.date-navigation-segment` | one of those three round buttons; home also `.home-done` for a moment after a press brought the card back                                                                                                                                                                                                                                                    |
| `.toolbar-button`          | every toolbar button, each an icon named by its tooltip; the buttons below carry it too                                                                                                                                                                                                                                                                      |
| `.add-event-button`        | the add button                                                                                                                                                                                                                                                                                                                                               |
| `.reset-button`            | the reset button: `.unavailable`, and hidden, while there is nothing to undo, but dimmed rather than hidden when it is also `.alone`, the only control in its row; `.reset-done` for a moment after a press                                                                                                                                                  |
| `.refresh-button`          | the refresh button: `.busy` while it turns, also `.unasked` for a load the card started itself, then `.refresh-done` or `.refresh-failed` for a moment after a press                                                                                                                                                                                         |
| `.legend-button`           | the calendar filter's button: `.filtered`, its dot, while the chips are not drawn and this device hides a calendar the card doesn't start hidden, or Only is on                                                                                                                                                                                              |
| `.search-button`           | the [search](/features/header-toolbar#searching-the-card) button                                                                                                                                                                                                                                                                                             |
| `.custom-button`           | one of your own buttons; its icon is `.custom-button-icon`                                                                                                                                                                                                                                                                                                   |
| `.custom-menu-button`      | the button your own buttons and the add button fold into on a narrow card                                                                                                                                                                                                                                                                                    |
| `.toolbar-button-icon`     | a button's icon                                                                                                                                                                                                                                                                                                                                              |
| `.toolbar-button-label`    | a view's name on its layout switcher segment, while the switcher shows words                                                                                                                                                                                                                                                                                 |
| `.toolbar-legend`          | the calendar chips, in the middle of the month's row                                                                                                                                                                                                                                                                                                         |
| `.legend-chip`             | one [profile's](/features/people) chip; `.hidden-calendar` while its events are hidden                                                                                                                                                                                                                                                                       |
| `.legend-menu`             | the menu the filter button opens; each profile in it is a `.legend-menu-row`, also `.hidden-calendar` while hidden, with its check, `.legend-menu-check`, and its name, `.legend-menu-name`; each calendar and list in a profile's split is a `.legend-menu-member`, and the line at its foot is `.legend-menu-scope`                                        |
| `.view-switcher`           | the layout switcher's track                                                                                                                                                                                                                                                                                                                                  |
| `.view-switcher-segment`   | one view in it; `.selected` for the one picked, which a card too narrow for it draws as a list, `.icon-only` while it shows its pictogram rather than its word                                                                                                                                                                                               |
| `.view-switcher-icon`      | a segment's pictogram                                                                                                                                                                                                                                                                                                                                        |

The menu is drawn opaque in the theme's card background, so the events never show through it.
A card-mod `background` or `background-color` on `.legend-menu` replaces that, so write an opaque
one. To tint the menu and still have the card keep it opaque, set `--ha-card-background` on
`.legend-menu` instead.

The controls are painted from six custom properties:

| Custom Property                        | Paints                                                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `--calendar-card-toolbar-fill`         | the buttons, the switcher's track and a hidden profile's chip                                                       |
| `--calendar-card-toolbar-fill-hover`   | a button or a hidden profile's chip under the pointer                                                               |
| `--calendar-card-toolbar-fill-pressed` | a button or a hidden profile's chip while it is pressed                                                             |
| `--calendar-card-toolbar-step-hover`   | a switcher's segment under the pointer, laid over the track, and the button beside a profile in the filter's menu   |
| `--calendar-card-toolbar-step-pressed` | a switcher's segment while it is pressed, laid over the track, and the button beside a profile in the filter's menu |
| `--calendar-card-toolbar-selected`     | the switcher's selected segment                                                                                     |

A segment's step is what the fill adds to a button, so a segment under the pointer draws what a
button beside it draws. The month's button, a menu's rows and the filter's **Show all** and
**Hide all** have no fill of their own, and wash under the pointer as an event does, in the card's
`accent_color`.

Set them on `.card-toolbar`, with `ha-card` in front so the rule outweighs the card's own; a
theme or a rule on `ha-card` does not reach them. The chips and the menu take them from the row
they sit in, and each chip tints itself, and each menu row washes under the pointer, from
`--calendar-card-legend-color`, the color of the profile, calendar or list it stands for:

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
title: Family Schedule
toolbar:
  show: true
card_mod:
  style: |
    ha-card .card-toolbar {
      --calendar-card-toolbar-fill: color-mix(in srgb, var(--primary-color) 15%, transparent);
      --calendar-card-toolbar-selected: var(--primary-color);
    }
    ha-card .view-switcher-segment.selected {
      color: var(--text-primary-color);
    }
```

### To-do Classes

A card with [to-do lists](/features/todos) draws them with classes of its own. Its sidebar and its
To-do view are drawn inside the card, so card-mod reaches them as it reaches the events:

| Class                | Element                                                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.todo-sidebar`      | the sidebar beside the calendar, holding a `.todo-sb-block` per list or Today heading                                                            |
| `.todo-view`         | the To-do view, in the calendar's place: its `.todo-rail` of `.todo-tile` destinations and its `.todo-pane`                                      |
| `.todo-board`        | All's cards, one `.todo-board-card` per list                                                                                                     |
| `.todo-row`          | one to-do in the sidebar or the To-do view: also `.todo-completed` once checked, `.todo-overdue` while overdue                                   |
| `.todo-ring`         | a to-do's circle; with `.locked`, the lock of one that can't be checked off                                                                      |
| `.todo-title`        | a to-do's title in a row                                                                                                                         |
| `.todo-list-heading` | a list's name, in its color                                                                                                                      |
| `.todo-counts`       | a list header's counts, in the sidebar and on All's cards: `.todo-badge` for the overdue ones, `.todo-count` for the open ones                   |
| `.todo-sb-choice`    | an avatar in the [List Switcher](/features/todos#the-list-switcher)'s row, `.todo-sb-switcher`                                                   |
| `.todo-sb-more`      | the **+N more** line under a list or Today heading the sidebar cuts short, or **Open in To-dos** under a list it shows alone, `.todo-sb-open`    |
| `.todo-sb-tile`      | a list's small title where a [profile shown alone](/features/todos#a-profile-with-several-lists) draws each of its lists as a tile               |
| `.todo-entry-date`   | today's overdue count on its date in list and column view, and on its line in a summary, a `.todo-entry`                                         |
| `.day-line`          | `ha-card` while it draws the [day line](/features/todos#the-day-line), as `::before` and `::after` on each `.event` and to-do row                |
| `.day-axis`          | the day's panel rows and a narrow month's list while the lists put to-dos on calendar days: bars and circles on one line                         |
| `.day-stems`         | beside `.day-line` where it is drawn only as stems between to-dos: tinted List and Columns, the day's panel, a narrow month's list               |
| `.events-tinted`     | `ha-card` while List's or Columns' events are tinted, and beside `.day-stems` on the day's panel rows and a narrow month's list while theirs are |
| `.day-heading`       | a List day's date while the day line is drawn, a heading; Columns' is its `.column-date-content`                                                 |
| `.todo-line`         | a to-do's line in month view, with `.todo-completed` and `.todo-overdue` as on a row                                                             |
| `.todo-grid-pill`    | a to-do with a date alone in grid view's all-day band                                                                                            |
| `.todo-grid-marker`  | a to-do with a time in grid view                                                                                                                 |
| `.todos-button`      | the toolbar's sidebar button: `.pressed` while the sidebar is open, `.overdue` while it shows the dot                                            |
| `.todos-entry`       | the layout switcher's To-dos segment                                                                                                             |

On a day with to-dos, an event a to-do or **+N more** follows carries `event-run-end`, and one a
to-do precedes `event-run-start`: a tinted event rounds that end, as the first and last of a day
do.

### Custom Title Styling

Center the card's title across the card, make it bold and underline it in the theme's primary
color:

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

With the [header toolbar](/features/header-toolbar) on, the title is the small
label over the month, inside `.toolbar-identity`, so it is centered in the room the date
navigation leaves rather than across the whole card; the rule above still reaches it. The month
is then the card's headline: it takes `title_font_size` and `title_color`, and a rule for the
title's look reaches the label, not the month. Style the month through `.toolbar-month`, and its
name, drawn bold, through `.toolbar-month-name`. The hidden copies the card keeps the heading's
room with, and measures it by, carry that class too, so a rule on it, `font-weight` say, changes
them alike and the heading keeps the right room.

### Highlight Today's Events

Make today's events stand out in List, Columns and Grid: larger, bold titles in the theme's
accent color, and wider accent bars that pulse between two colors. In grid view this reaches
today's timed events only, not its [all-day banners](#grid-view-classes). To tint today's whole
grid column instead, use [`time_grid.today_background_color`](/features/grid-view#shading-the-weekend).
The recipe reaches none of Month's events; to mark today there, use Month's
[shading options](/features/month-view#shading-the-weekend-today).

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

This works like the today recipe above, using the `tomorrow` class. It covers list and column
view: in grid view only the day's header, `.grid-day-header`, carries `tomorrow`, so no
selector reaches tomorrow's events by class. For example:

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

This rule covers the weekend in List and Column. Which days carry the `weekend` class
follows the [country set in Home Assistant](/features/filtering#showing-a-calendar-on-weekdays-only),
or its language when no country is set, so this rule shades Friday and Saturday in Israel
without being rewritten:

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

For Grid, use [`time_grid.weekend_background_color`](/features/grid-view#shading-the-weekend)
instead. Its tint spans the time axis and all-day band, which a rule on
`.grid-day-body.weekend` cannot reach. Today's column has an option of its own there,
[`time_grid.today_background_color`](/features/grid-view#shading-the-weekend), off by default. Month
has the same two in its own block,
[`month.weekend_background_color` and `month.today_background_color`](/features/month-view#shading-the-weekend-today),
which shade a day's whole cell.

### Frameless Calendar Integration

Remove the card's frame (its border, rounded corners, shadow and background) so the calendar
sits straight on the dashboard, or inside another card that draws a frame of its own. The text
then sits on whatever is behind the card, so check that it stays readable there.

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

This needs no card-mod: the built-in
[`time_position`](/features/event-content#time-beside-the-title) option draws the time at the end
of the title's line, on every row with a time or a countdown. A long title wraps and the time
ends its last line, or takes a line of its own where it does not fit; `title_max_lines` cuts the
title with the time on its last line, and `scroll_long_titles` keeps it on one line. A countdown
follows the time after a dot, and list view's progress bar takes a row of its own. `list:` and
`column:` can each set it for their own layout:

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
time_position: title
```

**→ [Heights, Spacing & Colors in the configuration reference](/reference/configuration#heights-spacing-colors)** — the card's own color, font and spacing options.
