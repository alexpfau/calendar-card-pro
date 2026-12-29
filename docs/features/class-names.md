# Class Names for Card-Mod

The CSS classes a [card-mod](/features/theming#card-mod-examples) rule can select. If you only want other colors, sizes or
spacing, an option or your theme does it without any of this: see [Theming & Card-Mod](/features/theming).

A rule that changes something the card writes on the element itself, from one of its options, needs `!important`.

## 📆 Day Container Classes

A rule for a whole day selects the element around it, and that is another one in each layout:

| Layout                             | Day container                        | What it is                               |
| ---------------------------------- | ------------------------------------ | ---------------------------------------- |
| List                               | `.day-table`                         | A day's rows                             |
| [Day Cards](/features/column-view) | `.day-column`                        | A day's column                           |
| [Grid](/features/grid-view)        | `.grid-day-header`, `.grid-day-body` | A day in the row of dates, and its hours |
| [Month](/features/month-view)      | `.month-day`                         | A day in its week                        |

Each carries what kind of day it is:

| Class        | Applied when       | In Grid         | In Month |
| ------------ | ------------------ | --------------- | -------- |
| `today`      | It is today        | header and body | yes      |
| `tomorrow`   | It is tomorrow     | header only     | yes      |
| `past-day`   | It is before today | header and body | yes      |
| `future-day` | It is not today    | header only     | no       |
| `weekend`    | It is on a weekend | header and body | yes      |

`future-day` is on past days too. For the days after today, use `.future-day:not(.past-day)`.

Name every layout's container in a rule, so that it still works in another one:

```css
.day-table.today .event-title,
.day-column.today .event-title,
.grid-day-body.today .event-title { ... }
```

In a List, the date beside a weekend is `.date-column.weekend`. For its `.weekday`, `.day` and `.month`, write a selector with
two classes, such as `.date-column .day`. What `weekend_*_color` and
[today's and past days' options](/features/layout-appearance#today-past-days) set needs `!important`. In italics, for example,
are past days with:

```yaml
card_mod:
  style: |
    .past-day .weekday, .past-day .day, .past-day .month,
    .month-day.past-day + .month-date { font-style: italic; }
```

A date stands in a heading, `.day-heading` in a List and `.column-day-heading` in Day Cards, so don't select it as a direct
child of its day: `.date-column .day-add-button`, not `.date-column > .day-add-button`.

In Day Cards, `.column-grid` holds the columns, and has `data-pinned` while each `.column-day-header` stays at the top as the
events scroll.

## 🗒️ Card & Event Classes

The card's outermost element, `.calendar-card-pro`, says which layout is drawn. A List has no class of its own:
`.calendar-card-pro:not(.column-view):not(.grid-view):not(.month-view)`.

| Class         | Applied when                                 |
| ------------- | -------------------------------------------- |
| `column-view` | [Day Cards](/features/column-view) are drawn |
| `grid-view`   | [Grid](/features/grid-view) is drawn         |
| `month-view`  | [Month](/features/month-view) is drawn       |

Every event is an `.event`, and a finished one also `past-event`. In a List, Day Cards and a small month's list it says where in
the day it stands. The only event of a day is both first and last, so for "the first of several" use
`.event-first:not(.event-last)`.

| Class          | Applied when                 |
| -------------- | ---------------------------- |
| `event-first`  | It is the first of its day   |
| `event-middle` | It is neither first nor last |
| `event-last`   | It is the last of its day    |

With an [`event_gap`](/features/layout-appearance#gaps-between-events) above zero:

| Class            | Carried by                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------- |
| `with-event-gap` | `.day-table` in a List, `.column-events` in Day Cards, `.month-day-table` in a small month's list |
| `event-gap-row`  | The empty row between two events in a List and a small month's list                               |

Some things are there only at times:

| Class               | Carried by                                                                                   | Applied when                                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `today-tile`        | Today's number, `.day`                                                                       | `today_indicator` is `tile`                                                                                                                                   |
| `with-today-tile`   | Every date in Day Cards and Grid, `.column-date-content`                                     | `today_indicator` is `tile`                                                                                                                                   |
| `event-now`         | `td.event` in a List and a small month's list, `.event` in Day Cards, `.month-line` in Month | The event is under way, takes less than a day, and `show_now_indicator` is on                                                                                 |
| `event-interactive` | `.event`, or `.event-button` in a List                                                       | A press on an event does something                                                                                                                            |
| `event-tappable`    | `td.event` in a List                                                                         | A press on an event does something                                                                                                                            |
| `event-text-scaled` | `.event`                                                                                     | Its calendar has a [`text_scale`](/features/core-settings#scaling-one-calendars-text) other than 1                                                            |
| `count-up`          | `.time-countdown`                                                                            | It says [how long ago](/features/event-content#counting-up-from-past-events) the event was                                                                    |
| `time-left`         | `.time-countdown`                                                                            | It says how much is [left](/features/event-content#time-left-on-a-running-event); in a List beside the bar, in `.time-left-run`                               |
| `time-beside-title` | `.event-content` in a List, Day Cards and a small month's list                               | `time_position` is `title`, as it always is in a month, and there is a time or a countdown. The time is in `.title-aside`, after `.summary` in `.summary-row` |
| `title-wrap`        | `.summary-row`                                                                               | The title wraps beside the time; `.title-room` keeps the time's place                                                                                         |
| `title-capped`      | `.summary-row` with `title-wrap`                                                             | `title_max_lines` is two or more                                                                                                                              |
| `fetch-error`       | The line that names a calendar that failed                                                   | A calendar [fails to load](/features/performance#when-a-calendar-fails-to-load)                                                                               |
| `calendar-waiting`  | The line that names a slow calendar; `shown` once you see it                                 | A calendar hasn't answered after 2 seconds                                                                                                                    |
| `page-pending`      | `.content-container`                                                                         | The days on screen wait for another page's events                                                                                                             |

And these are the parts:

| Part                                                                                         | Selector                                                                                                              | To change it                                                                                                                                                                                                              |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Title, time and place                                                                        | `.event-title`, `.time`, `.location`                                                                                  | A calendar's own `event_color` on a title needs `!important`                                                                                                                                                              |
| Accent bar                                                                                   | `.event-accent-bar`                                                                                                   | Its width is `vertical_line_width`, and `0px` hides it. Its color, `--calendar-card-event-accent-bar-color`, is on each event, so set it there with `!important`. All-day events in Grid, Month's bars and "+2" have none |
| [Today's tile](/features/layout-appearance#the-date-tile)                                    | Today's `.day`                                                                                                        | `today_indicator_color` and `today_day_color`. A rule for the number's color needs `!important`                                                                                                                           |
| ["Now"](/features/event-content#the-now-indicator)                                           | `.now-time`, with the word in `.now-indicator`                                                                        | `now_color`, or its `--calendar-card-now-ink` on `ha-card .event-now`                                                                                                                                                     |
| What a press reaches                                                                         | `.event-interactive`                                                                                                  | Without `.event` before it, which misses a List                                                                                                                                                                           |
| Everything hidden by the filter                                                              | `.calendars-hidden`, with `.calendars-hidden-show`                                                                    |                                                                                                                                                                                                                           |
| A calendar that failed                                                                       | `.fetch-error`, with `.fetch-error-icon`, `.fetch-error-text` and `.fetch-error-retry`                                | The theme's `--error-color`                                                                                                                                                                                               |
| [Month's name](/features/layout-appearance#naming-the-month-on-its-rule)                     | `.month-separator-labeled`, with `.month-separator-label` and, on a line, `.month-separator-line`                     | `month_separator_label_color` and `month_separator_label_font_size`; a rule for either needs `!important`. The line is the top border of `.month-separator-line`, no longer of `.month-separator`                         |
| [A week's dates](/features/layout-appearance#week-dates)                                     | `.week-dates`, in a List's rows in a `.week-separator` or a `.week-row-table`, in Day Cards in a `.column-week-dates` | The theme's `--secondary-text-color`; a rule for the color needs `!important`                                                                                                                                             |
| [A weekend's dates](/features/layout-appearance#date-column-customization) with a background | `.weekend-dates` on the card                                                                                          | `weekend_background_color`, or `--calendar-card-weekend-date-background`                                                                                                                                                  |

The accent bar isn't a border of `.event`, so a border there doesn't change it. It stands in the event's padding: a rule with
less `padding` lets the text run under it.

## 🕐 Grid Classes

| Class                  | What it is                                                                                                                           | Also carries                                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `.grid-event`          | An event among the hours                                                                                                             | `.event`, `.past-event`; `.grid-event-now` under way; `.clipped-top`, `.clipped-bottom` past the hours shown; `.grid-event-raised` over another |
| `.grid-event-overflow` | "+2" in place of events without room                                                                                                 | `.event`, `.grid-event`; for real events alone, `.grid-event:not(.grid-event-overflow)`                                                         |
| `.grid-banner`         | An all-day event above the hours. It can span days, so it is in no day's container                                                   | `.event`, `.past-event`; `.continues-before`, `.continues-after` past the days shown                                                            |
| `.grid-more`           | "+2 more" there                                                                                                                      |                                                                                                                                                 |
| `.grid-head`           | The dates and week numbers                                                                                                           | `data-pinned` while the events scroll under it, `data-pinned="alone"` where the all-day events do too                                           |
| `.grid-allday-row`     | The row of all-day events                                                                                                            | `data-pinned` while the hours scroll under it                                                                                                   |
| `.week-row`            | The week over a single day, a `.week-day` for each date                                                                              | `[aria-pressed="true"]` on the open day; `.today`, `.weekend`, `.past-day`                                                                      |
| `.grid-now-line`       | The line at now, with `.grid-now-dot`. To recolor it all, set [`now_color`](/features/grid-view#the-now-line)                        |                                                                                                                                                 |
| `.grid-now-pill`       | The time beside the hours, in `.grid-now-pill-track` over `.grid-axis`                                                               |                                                                                                                                                 |
| `.grid-now-rail`       | The faint line across the other days                                                                                                 |                                                                                                                                                 |
| `.grid-weekend`        | The [weekend's shading](/features/grid-view#shading-the-weekend), one piece for both days. One day of it is `.grid-day-body.weekend` |                                                                                                                                                 |
| `.grid-today`          | Today's shading                                                                                                                      |                                                                                                                                                 |

With [lanes](/features/lanes), each event has its lane in `data-lane`, so `.grid-event[data-lane="profile:anna"]` selects
Anna's.

## 🏊 Lane Classes

In a List and Day Cards with [lanes](/features/lanes):

| Class               | What it is                                                                 | Also carries                                                                             |
| ------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `.lane-header`      | A lane's head                                                              | `data-lane`; its color in `--calendar-card-lane-accent`                                  |
| `.lane-label`       | The avatar, picture, icon or text there                                    |                                                                                          |
| `.lane-initial`     | The initials, where there is none                                          |                                                                                          |
| `.lane-name`        | The name                                                                   |                                                                                          |
| `.lane-cell`        | A lane's part of a day                                                     | `data-lane`; `.lane-across` for "No events" across all lanes                             |
| `.lane-matrix`      | All of it in a List: `.lane-heads`, and a `.lane-day` for each day         | `.lane-matrix-scrolls` while the lanes scroll sideways, and the card has `.lanes-scroll` |
| `.lane-week-number` | The first week's number in a List, over the dates, with its `.week-number` |                                                                                          |

`data-lane` is `profile:` and the profile's `id`, or the name a profile's `lane` gives it: `.lane-cell[data-lane="profile:anna"]`.
A `.lane-day` has `today`, `past-day` and `weekend`, as a `.day-table` does. In Day Cards, `.column-grid` has `.with-lanes`.

## 🗓️ Month Classes

| Class                  | What it is                                                                                                                                                              | Also carries                                                                                             |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `.month-container`     | The month                                                                                                                                                               | `.month-narrow` for the [small one](/features/month-view#the-narrow-month), with `.with-week-numbers`    |
| `.month-weekdays`      | The weekdays, each a `.month-weekday`, on a weekend with `.weekend`                                                                                                     | `data-pinned` while the weeks scroll under them                                                          |
| `.month-week`          | A week                                                                                                                                                                  |                                                                                                          |
| `.month-day`           | A day. In the wide month an empty box: its date is the next element, `.month-day.today + .month-date`, and its events lie over it. In the small month it holds its date | `.today`, `.tomorrow`, `.past-day`, `.weekend`; `.other-month`; `.month-selected` for the chosen day     |
| `.month-date`          | The date: its number, `.day`, and on a 1st its name, `.month-date-month`                                                                                                | `.today-tile` on today's `.day`                                                                          |
| `.month-week-number`   | A week's number                                                                                                                                                         | `.current` on this week's in the small month                                                             |
| `.month-bar`           | An event over days                                                                                                                                                      | Those of Grid's banner: `.event`, `.grid-banner`, `.past-event`, `.continues-before`, `.continues-after` |
| `.month-line`          | An event with a time, with `.month-line-label`, `.month-line-title` and `.month-line-time`                                                                              | `.event`, `.past-event`, `.event-now`                                                                    |
| `.month-more`          | "+2 more"                                                                                                                                                               |                                                                                                          |
| `.month-narrow-marks`  | The mark under a small day, a `.month-narrow-mark` for each event and to-do                                                                                             |                                                                                                          |
| `.month-day-list`      | The list under a small month: `.month-day-list-header` with `.month-day-list-date`, then `.month-day-list-rows` or `.month-day-list-empty`                              | Its rows are a List's `td.event`, in `table.month-day-table`                                             |
| `.month-day-list-more` | "+2 more" there                                                                                                                                                         |                                                                                                          |

The panel that "+2 more" opens is a dialog outside the card, and card-mod on the card doesn't reach it.

## ☑️ To-do Classes

The sidebar and the To-do view of a card with [to-do lists](/features/todos) are inside the card, so rules reach them:

| Class                | What it is                                                                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.todo-row`          | A to-do in the sidebar or the To-do view: `.todo-completed` once checked, `.todo-overdue` while overdue                                                             |
| `.todo-ring`         | Its circle; `.locked` where it can't be checked off                                                                                                                 |
| `.todo-title`        | Its title                                                                                                                                                           |
| `.todo-list-heading` | A list's name                                                                                                                                                       |
| `.todo-counts`       | A list's counts: `.todo-badge` for the overdue ones, `.todo-count` for the open ones                                                                                |
| `.todo-sidebar`      | The sidebar, with a `.todo-sb-block` for each list or heading                                                                                                       |
| `.todo-sb-choice`    | An avatar in the [List Switcher](/features/todos#the-list-switcher), `.todo-sb-switcher`                                                                            |
| `.todo-sb-more`      | "+2 more" under a list, or `.todo-sb-open` under one shown alone                                                                                                    |
| `.todo-sb-tile`      | A list's title where a [profile shown alone](/features/todos#a-profile-with-several-lists) has several                                                              |
| `.todo-view`         | The To-do view: its `.todo-rail` of `.todo-tile`, and its `.todo-pane`                                                                                              |
| `.todo-board`        | All, with a `.todo-board-card` for each list                                                                                                                        |
| `.todo-entry-date`   | The count of overdue ones beside today's date, a `.todo-entry`                                                                                                      |
| `.todo-line`         | A to-do in Month, with `.todo-completed` and `.todo-overdue`                                                                                                        |
| `.todo-grid-pill`    | One without a time in Grid                                                                                                                                          |
| `.todo-grid-marker`  | One with a time in Grid                                                                                                                                             |
| `.day-line`          | `ha-card`, a small month's list and a day's panel while they draw the [day line](/features/todos#the-day-line), as `::before` and `::after` of each event and to-do |
| `.day-stems`         | The same where the line is only pieces between to-dos                                                                                                               |
| `.day-axis`          | A day's panel, or a small month's list, with bars and circles on one line                                                                                           |
| `.events-tinted`     | `ha-card` while a List's or Day Cards' events have a tint, and a small month's list and a day's panel while theirs do                                               |
| `.todos-button`      | The toolbar's button for the sidebar: `.pressed` while it is open, `.overdue` with its dot                                                                          |
| `.todos-entry`       | To-do in the layout switcher                                                                                                                                        |

An event followed by a to-do has `event-run-end`, and one after a to-do `event-run-start`: a tinted event is round there.

## 🧰 Header Toolbar Classes

With the [toolbar](/features/header-toolbar) on, `.header-container` has `.has-toolbar`, and holds one or two rows. The title is
then a small line over the month; select it as `.header-container h1.card-header`, without a `>`.

| Class                  | What it is                                                                                                                                                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.card-toolbar`        | Either row: `.toolbar-actions` with the buttons, `.toolbar-heading` with the month. The second has `.chips-shown`, `.short-month`, or `.large-controls` with [`size: large`](/features/header-toolbar#larger-arrows-chips) |
| `.toolbar-start`       | The buttons at the start                                                                                                                                                                                                   |
| `.toolbar-end`         | The buttons at the end                                                                                                                                                                                                     |
| `.toolbar-identity`    | The title and the month                                                                                                                                                                                                    |
| `.toolbar-month`       | The month: `.toolbar-month-text`, in it `.toolbar-month-name`, and `.toolbar-month-button` where a press opens the date picker                                                                                             |
| `.toolbar-heading-end` | The end of the month's row, with the arrows                                                                                                                                                                                |
| `.date-navigation`     | The arrows and the home button, each a `.date-navigation-segment`; `.home-done` right after a press                                                                                                                        |
| `.toolbar-button`      | Every button, with its `.toolbar-button-icon`                                                                                                                                                                              |
| `.add-event-button`    | Add                                                                                                                                                                                                                        |
| `.reset-button`        | Reset: `.unavailable` with nothing to undo, `.alone` as the only button of its row, `.reset-done` right after a press                                                                                                      |
| `.refresh-button`      | Refresh: `.busy` while it turns, `.unasked` where the card began by itself, then `.refresh-done` or `.refresh-failed`                                                                                                      |
| `.search-button`       | [Search](/features/header-toolbar#searching-the-card)                                                                                                                                                                      |
| `.legend-button`       | The calendar filter; `.filtered` with its dot                                                                                                                                                                              |
| `.custom-button`       | One of your own, with its `.custom-button-icon`                                                                                                                                                                            |
| `.custom-menu-button`  | The one they fold into on a narrow card                                                                                                                                                                                    |
| `.toolbar-legend`      | The chips, each a `.legend-chip`; `.hidden-calendar` while hidden                                                                                                                                                          |
| `.legend-menu`         | The filter's menu: `.legend-menu-row` for a profile, with `.legend-menu-check` and `.legend-menu-name`; `.legend-menu-member` for one of its calendars; `.legend-menu-scope` at its foot                                   |
| `.view-switcher`       | The layout switcher, each layout a `.view-switcher-segment`: `.selected`, or `.icon-only` with its `.view-switcher-icon` in place of its `.toolbar-button-label`                                                           |

If you give `.legend-menu` a background, make it opaque, or the events show through. `--ha-card-background` on it tints it and
keeps it so.

These colors are set on `.card-toolbar`, with `ha-card` before it. A theme doesn't reach them:

| Custom Property                        | What it colors                                                                                  |
| -------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `--calendar-card-toolbar-fill`         | The buttons, the switcher, and a hidden profile's chip                                          |
| `--calendar-card-toolbar-fill-hover`   | A button, or a hidden profile's chip, under the pointer                                         |
| `--calendar-card-toolbar-fill-pressed` | A button, or a hidden profile's chip, while pressed                                             |
| `--calendar-card-toolbar-step-hover`   | A layout in the switcher, or the arrow beside a profile in the filter's menu, under the pointer |
| `--calendar-card-toolbar-step-pressed` | The same while pressed                                                                          |
| `--calendar-card-toolbar-selected`     | The selected layout                                                                             |

A chip and a row of the menu take their tint from `--calendar-card-legend-color`, their profile's color.

```yaml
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

**→ [Heights, Spacing & Colors in the configuration reference](/reference/configuration#heights-spacing-colors)**
