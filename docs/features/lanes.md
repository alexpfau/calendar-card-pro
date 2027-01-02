# Calendar Lanes

Lanes give each [profile](/features/people) a fixed place in every day, so you see at a glance whose day is full and who is
free. A lane stays where it is, even on a day it has nothing.

## 🏊 A Lane per Profile

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_family_hub_lanes.png" alt="A wall tablet with Day Cards beside the to-dos: a row for each of Anna, Ben, Leo and Home across Monday to Friday, with their faces beside their names, their events as tinted boxes and their to-dos with circles in their own row"><br>

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - name: Anna
    person: person.anna
    calendars:
      - calendar.anna
      - calendar.anna_work
  - name: Ben
    person: person.ben
    calendars:
      - calendar.ben
lanes: true
```

| Layout                                           | What a lane is              |
| ------------------------------------------------ | --------------------------- |
| [List](#a-column-per-lane-in-a-list)             | A column beside the dates   |
| [Day Cards](#a-row-per-lane-in-day-cards)        | A row across the days       |
| [Grid](#a-slice-per-lane-in-grid)                | A part of every day's hours |
| [A pressed day](/features/actions#opening-a-day) | The same, one day large     |

Month, Year and the Summary have none. The lanes follow the order of `profiles`, and each has its profile's avatar and name
at its top. In the visual editor they are **Calendar Lanes**, on a layout's **How It Opens**.

### Lanes in Some Layouts Only

A line in a layout's block counts for that layout, and one in a mode's block for that mode:

```yaml
time_grid:
  day:
    lanes: true # one day by the hour, and none over several days
```

Viewers can turn them on and off on their device, with **Lanes** in the
[mode button's](/features/header-toolbar#choosing-how-a-layout-is-drawn) menu.

## 👥 Who Has a Lane

Every lane takes width from the others, so give one only to what needs it. `lane` on a profile says where its events and
to-dos go:

| `lane`                            | Where they stand                                           | Good for                                    | In the visual editor |
| --------------------------------- | ---------------------------------------------------------- | ------------------------------------------- | -------------------- |
| -                                 | In a lane of their own                                     | Anybody you compare with the others         | **Its Own Lane**     |
| another profile's `id`, or a name | In [one lane with others](#one-lane-for-several-calendars) | Anna's work beside Anna's own plans         | **Share a Lane**     |
| `others`                          | In the last lane, [Others](#a-lane-for-everybody-else)     | Whoever matters less here                   | **In Others**        |
| `false`                           | [Across all lanes](#across-all-lanes)                      | The family's dinner, the shopping, holidays | **No Lane**          |

In the visual editor it is **Lane** on a profile's page. A profile whose calendars all have
[`event_type: all_day`](/features/filtering#separating-all-day-from-timed-events) has no lane in Grid by itself: its events
stand above the hours, across all lanes.

### One Lane for Several Calendars

All calendars of a profile share its lane. To put two profiles into one, name the other's `id`, or write the same name on
both:

```yaml
lanes: true
profiles:
  - id: anna
    name: Anna
    calendars:
      - calendar.anna
  - name: Anna Work
    lane: anna # in Anna's lane
    calendars:
      - calendar.anna_work
  - name: Ben
    lane: Kids
    calendars:
      - calendar.ben
  - name: Mia
    lane: Kids
    calendars:
      - calendar.mia
```

### A Lane for Everybody Else

`lane: others` puts a profile into one lane at the end, **Others**, under a gray icon of several people. Each event there has
its profile's avatar:

```yaml
lanes: true
profiles:
  - name: Anna
    calendars:
      - calendar.anna
  - name: Ben
    calendars:
      - calendar.ben
  - name: Bins
    lane: others
    calendars:
      - calendar.bins
```

Anyone at the card can still give them a lane of their own on that device, or move somebody else into Others: see
[Choosing Who Has a Lane](/features/header-toolbar#choosing-who-has-a-lane). Others is there only while somebody is in it. If
one of your profiles has the `id` `others`, the line means that one.

### Across All Lanes

With `lane: false`, a profile's events and to-dos are there for everybody:

```yaml
lanes: true
profiles:
  - name: Anna
    calendars:
      - calendar.anna
  - name: Ben
    calendars:
      - calendar.ben
  - name: Family
    lane: false
    calendars:
      - calendar.family
    todo_lists:
      - todo.family
```

- **A List and Day Cards** show them in a row over the lanes.
- **Grid** shows its events above the hours, one with a time with that time in front. A to-do with a time stands at its hour,
  as wide as the day, or above the hours where an event is in its way.
- **An event that somebody with a lane has too** stands in that lane alone, with both avatars, where
  [`filter_duplicates`](/features/filtering#filtering-duplicate-events) draws it once.

## 📜 A Column per Lane in a List

```yaml
view: agenda
agenda:
  lanes: true
```

Each day is a row and each person a column. Where the lanes don't fit, they scroll sideways and the dates stay. A day with
nothing for anybody says so once. On a card with a height the days [scroll on](/features/layout-appearance#scrolling-on)
under the names, which stay at the top.

## 🗄️ A Row per Lane in Day Cards

In [Day Cards](/features/column-view) the names stand before the first day, and on a phone over each row. Each row is as tall
as its fullest day, so a week reads like a chart.

## 🕐 A Slice per Lane in Grid

```yaml
view: time_grid
days_to_show: 3
time_grid:
  lanes: true
```

Events that overlap within a lane share it, and never take from another. The names stand under each date. On one day, each
lane has its own all-day events and to-dos too, and more lanes than fit are a swipe away.

`time_grid → lane_headers: never` leaves the names out, and each event then shows whose it is.

## 📏 How Narrow a Lane May Be

`min_lane_width` is the narrowest a lane may be, in pixels: `112` in a List and `56` in Grid. Below it, a List scrolls its
lanes, and Grid shows fewer days:

```yaml
time_grid:
  min_lane_width: 48 # more days on the same card
```

| Option                    | Type   | Default                 | Description                                                                                  |
| ------------------------- | ------ | ----------------------- | -------------------------------------------------------------------------------------------- |
| `min_lane_width`          | number | `112`, and `56` in Grid | For a List and Grid. One day in Grid has at least 64 for each lane, unless you write another |
| `agenda → lanes_fallback` | string | `scroll`                | What a List does where they don't fit: `scroll`, or `list`, a plain List without lanes       |

- **A line at the top level** counts for both. To change one, write it in its block.
- **A day you open** from any layout goes by the line for Grid's Day, `time_grid → day → min_lane_width`, or else by
  Grid's, or else by the card's.
- **Four lanes in Grid** make a day 224 pixels wide, so a week of them needs a card of about 1,670.
- **Hiding somebody** in the [filter](/features/header-toolbar#showing-hiding-calendars) leaves room, and Grid then shows more
  days.

## 🧾 Lines Between Lanes

A List and Day Cards have a light line between two lanes:

| Option                 | Type   | Default                                                     | Description               |
| ---------------------- | ------ | ----------------------------------------------------------- | ------------------------- |
| `lane_separator_width` | string | `1px`                                                       | Its width; `0px` for none |
| `lane_separator_color` | string | `color-mix(in srgb, var(--divider-color) 75%, transparent)` | Its color                 |

The line between two days is [`day_separator_width`](/features/layout-appearance#week-numbers-visual-separators).

## 🖼️ Telling Lanes Apart

Give each profile a color and an [avatar](/features/people#name-color-avatar). The avatar then stands at the lane's top, and
its events leave it out and keep their calendar's [label](/features/core-settings#choosing-how-a-label-is-read). In a lane
several profiles share, each event keeps its avatar.

A calendar that couldn't be loaded says **Unavailable** in its lane, with **Retry**.

## ➕ Adding & Moving Events

With [`day_tap_action → action: add-event`](/features/actions#tapping-a-day-to-add-an-event), a press in somebody's lane starts an event in the
first of their calendars that takes new ones. Dragging an event in Grid changes its time and day, never whose it is: dropped in another lane, it
goes back to its own.

## ☑️ To-do Lists in a Lane

A profile's [to-dos](/features/todos#in-a-profiles-lane) stand in its lane, beside its events. A profile of lists alone has
one after the others.

## 📋 Shared Events

With [`filter_duplicates`](/features/filtering#filtering-duplicate-events), a dinner in Anna's and Ben's calendars stands once
in each of their lanes.

Over one day of Grid, an all-day event of theirs reaches over both lanes where they are neighbors, and else stands in each.
`allday_band_max_rows` counts for each lane there.

**→ [Days & Events in the configuration reference](/reference/configuration#days-events)**, and
[Profiles](/reference/configuration#profiles).
