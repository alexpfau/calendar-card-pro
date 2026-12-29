# Event Content & Display

What an event says on the card: its time, its place, how long until it starts, and how all-day and past events look. And
what a day without events says.

Most of these can differ [per layout](/features/layouts#per-view-options). [Month](/reference/configuration#in-month) and
the [Summary](/reference/configuration#in-summary) have room for a few of them only.

## 📅 Calendar Events Display

```yaml
event_font_size: 16px
event_color: 'var(--primary-text-color)'
```

A font size may be `14px`, `1.2em`, `120%` or `large`. An icon size is a length such as `14px` or `1.2em`, not a
percentage.

### Showing Today When It Is Empty

A List leaves out days without events. `show_empty_days: true` keeps them all, and `show_empty_today: true` today alone,
so a free day reads as free:

```yaml
show_empty_today: true
```

Day Cards and Grid show every day unless you write `show_empty_days: false`, and Month always does.

### Custom Empty-Day Text

`empty_day_text` replaces "No events", such as on a meal plan:

```yaml
show_empty_days: true
empty_day_text: Leftovers
```

Empty, or without it, the card says "No events" again.

### Hiding the Card When Empty

`hide_when_empty: true` takes the card off the dashboard while the days it opens with hold nothing, and brings it back by
itself:

```yaml
hide_when_empty: true
```

It wins over the texts above.

::: details When the Card Stays Anyway

- While you edit the dashboard.
- On a card with to-do lists.
- While somebody has turned the page or hidden a calendar on this device.
- While a calendar can't be loaded, so that an outage doesn't look like a free week.
- Where an event is there but not drawn, such as one outside Grid's hours or past a compact limit.

:::

## 🏷️ The All-Day Badge

A pill in the calendar's color around an all-day event's title, or around the words "All day":

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_allday_badge_title_v5.png" alt="The all-day pill wrapped around the event title, in each calendar's own color" width="600"><br>

```yaml
allday_badge: title
show_single_allday_time: false # the pill says it already
```

| Option               | Type   | Default  | Description                                                                                                                    |
| -------------------- | ------ | -------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `allday_badge`       | string | `off`    | `title` around the title, `time` around "All day", or `off`                                                                    |
| `allday_badge_style` | string | `subtle` | `subtle`, a light tint; `outline`; `tinted`, both; or `filled`                                                                 |
| `allday_badge_color` | string | `accent` | `accent` for each calendar's color, `text` for the color of the text it stands around, or one color for all, such as `#ff6c92` |

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_allday_badge.png" alt="The all-day pill on the time row, beside the clock icon" width="600"><br>

This is `time`. List and Day Cards have the pill, and a Summary its own.

- **It holds one line.** A longer title ends in "…".
- **Its words stay readable:** in a darker or lighter shade of the color, but for `filled`, where they are black or white.
- **With `title`, the calendar's [label](/features/core-settings#choosing-how-a-label-is-read)** goes into the pill, an icon
  or a picture in a circle at its start.
- **The middle days of a longer timed event** have one too, where it is [shown on each day](/features/multi-day-events).

### Hiding the Time Row

To leave "All day" out:

| Option                      | Type    | Default | Description                                                          |
| --------------------------- | ------- | ------- | -------------------------------------------------------------------- |
| `show_single_allday_time`   | boolean | `true`  | The words on an all-day event of one day                             |
| `show_multiday_allday_time` | boolean | `true`  | The words on a longer one, which say when it ends or which day it is |

`show_location_allday: false` and `show_description_allday: false` leave those out on all-day events alone.

### Hiding Calendar Labels

`show_labels: false` hides what stands before the titles, [avatars](/features/people#avatars-before-a-title) and
[labels](/features/core-settings#choosing-how-a-label-is-read) alike, such as in Month alone:

```yaml
month:
  show_labels: false
```

## ⏱️ Time & Location Information

```yaml
time_24h: false # 9:05 PM
show_location: true
remove_location_country: true
```

| Option                 | Type              | Default  | Description                                                    |
| ---------------------- | ----------------- | -------- | -------------------------------------------------------------- |
| `show_time`            | boolean           | `true`   | Show when an event is                                          |
| `show_end_time`        | boolean           | `true`   | Show when it ends                                              |
| `time_24h`             | string or boolean | `system` | `true`, `false`, or `system` for your Home Assistant profile's |
| `time_two_digit_hours` | boolean           | `false`  | `09:05` for `9:05`                                             |
| `show_location`        | boolean           | `true`   | Show where it is. Off in Grid                                  |

Sizes, colors and icons are in the [reference](/reference/configuration#events).

### Event Duration

`show_duration: true` says how long an event lasts: "16:00 - 16:30 (30 min)", "(3 days)".

### Time Beside the Title

`time_position: title` puts the time at the end of the title's line, and saves a line per event on a wide card:

```yaml
agenda:
  list:
    time_position: title
    title_max_lines: 1 # one event, one line
```

Keep to one line only where the events have about 360 pixels. On a narrower card, little is left of the title.

### Removing Country Names

`remove_location_country: true` leaves the country off an address. To take off only some, name them:

```yaml
remove_location_country: 'USA|United States'
```

It is a regular expression for the end of the location, so "Paris, France" stays.

### The Location Icon

A place has a map marker, and a Microsoft Teams meeting the Teams icon. A calendar can have its own:

```yaml
profiles:
  - calendars:
      - entity: calendar.work
        location_icon: mdi:office-building
```

`mdi:map-marker-outline` gives Teams meetings the marker again.

## 📝 Event Description Display

```yaml
show_description: true
description_max_lines: 3
```

It is off by default. Any formatting your calendar wrote into the text is taken out. A calendar can have its own
`show_description`, and `show_location`, as `true` or `false`.

::: tip Hidden Here Is Not Private
These options tidy the card. A press on an event still shows its place and description. To keep them to yourself, use
[`private: true`](/features/core-settings#keeping-a-calendar-private).
:::

## 🎂 Birthday Ages & Anniversary Counts

Write `YEAR=1976` into a birthday's description, and the card counts, every year anew:

```text
Anna's Birthday  →  Anna's Birthday (50)
```

It needs no option, and works for a wedding too. The card never shows the marker itself. The story
[Birthdays & Holidays](/guide/birthdays-and-holidays) is built around it.

### Writing the Marker

Write the year of birth into the event in your calendar. Not every form counts:

| You write                                    | The card shows |
| -------------------------------------------- | -------------- |
| `YEAR=1976`, `year:1976`                     | `(50)` in 2026 |
| `Born YEAR=1976 in Bristol`                  | `(50)` in 2026 |
| `YEAR = 1976`, `Academic Year: 2025`         | nothing        |
| the year of the event itself, or a later one | nothing        |

No spaces around the `=` or the `:`, four digits, and a word of its own.

### Changing the Year Later

An event's details show the count in the title, and the year in a row of its own, **Since**. Type another year there, up
to the event's own, or empty the field to take the marker out. The row then goes once you leave it, and to count again
you add a marker to the notes. The notes appear without the marker until you edit them: then they stand there as they
are stored, marker included.

With several markers in one description, the first one counts. Take it out, and the next one does.

In notes that hold formatting or links as HTML, **Since** only shows the year. Change it in the notes there.

A search for `1976` finds the event too.

### Reading Birth Years From a Read-Only Calendar

Where you can't write a marker, tell the card where the year stands, with a regular expression whose first group is the
year:

```yaml
profiles:
  - calendars:
      # "Anna (1996)" as the title, as Nextcloud writes it
      - entity: calendar.contact_birthdays
        year_field: title
        year_pattern: '\(\*?(\d{4})\)\s*$'
        replace_pattern: '\s*\(\*?\d{4}\)\s*$' # takes the year off the title
      # "* 21 Dec 1944" in the description, as mailbox.org writes it
      - entity: calendar.birthdays
        year_pattern: '^\*\s*\d{1,2}[\s.-]+\S+?[\s.-]+(\d{4})\b'
```

| Option                     | Type   | Default       | Description                                                   |
| -------------------------- | ------ | ------------- | ------------------------------------------------------------- |
| `calendars → year_pattern` | string | -             | A regular expression. Its first group must be the four digits |
| `calendars → year_field`   | string | `description` | Where it looks: `description` or `title`                      |

In the visual editor it is **Year Pattern** on the calendar's page. An event it doesn't match may still have a `YEAR=`. The
card takes only `YEAR=` out of a description, so a birth date your provider writes there shows with `show_description`.

## ✂️ Limiting Lines Per Field

Long text wraps. A limit cuts it with "…", and `0`, the default, is none:

```yaml
title_max_lines: 2
location_max_lines: 1
```

There are `title_max_lines`, `time_max_lines`, `location_max_lines` and `description_max_lines`. In Grid a
title's limit counts up to three, and `time_max_lines` does nothing.

## ↔️ Scrolling Long Titles

`scroll_long_titles: true` keeps a title on one line and moves it sideways where it is too long. It suits narrow days:

```yaml
time_grid:
  scroll_long_titles: true
```

[To-dos on the days](/features/todos#on-calendar-days) scroll with the events around them. In Grid, the
all-day events and to-dos at the top keep still. On a device set to reduce motion, nothing moves, and every title that is
too long ends in "…".

## ⏳ Countdown Display

"in 20 minutes", "tomorrow", "in 3 days": how long until an event starts.

```yaml
show_countdown: true
countdown_max_days: 7
```

| Option                  | Type              | Default | Description                                                                                         |
| ----------------------- | ----------------- | ------- | --------------------------------------------------------------------------------------------------- |
| `show_countdown`        | boolean or string | `false` | `true`, or [`once_per_day`](#repeated-countdowns)                                                   |
| `countdown_max_days`    | number            | -       | Only for events within so many days, before and after. `0` is today alone; unset, there is no limit |
| `countdown_exact_days`  | boolean           | `false` | "in 30 days" for "in a month", and "in 1 day" for "tomorrow"                                        |
| `show_countdown_allday` | boolean           | `true`  | On all-day events too                                                                               |
| `show_time_left`        | boolean           | `false` | ["47 min left"](#time-left-on-a-running-event) on what is on now                                    |

It counts by the date: an event on Friday is "in 3 days" all of Tuesday. List, Day Cards and Grid have countdowns; Month
has none.

### Counting Up From Past Events

An event that is over says how long ago it was, such as "13 days ago". With past events shown, a calendar becomes a log:
when was the filter last changed?

```yaml
show_countdown: true
show_past_events: true
```

The [House Log](/guide/house-log) is such a card.

### Repeated Countdowns

With `show_countdown: once_per_day`, two bins on one day say "tomorrow" once. It is for a List and Day
Cards, and later today each event keeps its own.

### Time Left on a Running Event

`show_time_left: true` says "47 min left" while an event is on, with or without a countdown before it.

### Countdowns for One Calendar

Each of these can stand on a calendar too, and wins there:

```yaml
profiles:
  - calendars:
      - entity: calendar.bins
        show_countdown: once_per_day
        countdown_max_days: 7
      - calendar.family
```

To count down to everything on a card with a limit, give the calendar a large one, such as `3650`.

## 🕒 Past Events Display

A List and Day Cards leave out what is over, and Grid and Month keep it, dimmed:

```yaml
show_past_events: true
past_event_opacity: 75 # default: 60, and 100 for not dimmed
```

An event is over when it ends, and finished events then disappear from a List and Day Cards. To keep ended events, write
`show_past_events: true`. `past_event_opacity: 0` makes it invisible, but it still takes its room and counts;
`show_past_events: false` takes it away. An all-day event is over at midnight, or at its
[`allday_expires_at`](/features/filtering#retiring-all-day-events-during-the-day).

## 🟢 The Now Indicator

What is on now has "Now" before its time, in green:

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_today_indicator.png" alt="A list card with an event under way: its clock filled in, Now and a dot before its time, the time in green and a progress bar beside it, between an all-day event and two events still to come" width="600"><br>

```yaml
show_now_indicator: false # turns it off
now_color: '#ef4444' # another color
```

All-day events, and others of a full day or longer, are never marked. In Grid the [now line](/features/grid-view#the-now-line)
runs through what is on.

## ⏭️ Now & Next

What is on now and what comes next, above the days and large enough to read from across the room: "Client call · until
11:00" and "10:30 · Project review".

```yaml
now_next: true
```

| Option               | Type    | Default                 | Description                                                |
| -------------------- | ------- | ----------------------- | ---------------------------------------------------------- |
| `now_next`           | boolean | `false`                 | Say what is on now and what comes next, in Agenda and Grid |
| `now_next_font_size` | string  | 1.5 × `event_font_size` | How large, where there is room                             |

Now and Next stand on one line where both fit, and one above the other on a narrow card. They are there while today is on
screen, and a press on either does what a press on the event does. Where nothing is on, or nothing comes, that part isn't
there. Of several events that are on, two are named, or one on a low card, and "+2 now" counts the others and lists the day.
All-day events are left out. Now is in the green of [`now_color`](#the-now-indicator) and
Next in the card's `event_color`, whatever colors a calendar has. When nothing more begins today, Next names the day: "Tomorrow · 16:00 · Piano". In the visual editor both are on **Card & Header**. The
story [Family Hub](/guide/family-calendar) has it on a kitchen wall.

## 🎨 Event Text in Calendar Colors

Write `accent` for a text's color, and each event has it in its own calendar's color:

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_family_agenda.png" alt="A three-day family agenda whose timed events have titles in their calendars' colors, pink, green, gray and gold, each a readable shade of the accent bar beside it, and whose all-day titles sit in filled pills of those colors" width="600"><br>

```yaml
event_color: accent
time_color: accent
```

`event_color`, `time_color`, `location_color`, `description_color` and `progress_bar_color` take it. The color is made a
little darker or lighter where it would be hard to read. Grid starts that way. In the visual editor one switch sets all
five: **Use Calendar Colors For Event Text**, on **Event Appearance**.

## 🌈 Weekend Day Styling

Dates on a weekend can have a color of their own, in every layout:

```yaml
weekend_weekday_color: '#E67C73' # Sat, Sun
weekend_day_color: '#E67C73' # the number
weekend_month_color: '#E67C73' # the month
```

Which days are the weekend follows the
[country set in Home Assistant](/features/filtering#showing-a-calendar-on-weekdays-only). Today's own colors win. To shade
whole days, see [Shading the Weekend](/features/grid-view#shading-the-weekend).

## 🌐 Language

The card writes in your Home Assistant profile's language, or in the one you name:

```yaml
language: de
```

It takes a code such as `de`, `nb`, `zh-cn` or `en-gb`. Without that language, the card follows Home Assistant, and then English. Words the card
borrows from Home Assistant, such as "Search" and those in an event's details, follow your profile.

## 📊 Progress Bar Display

`show_progress_bar: true` fills a bar while an event is on:

```yaml
show_progress_bar: true
progress_bar_color: accent
```

An event of a full day or longer says ["Day 3 of 5"](/features/multi-day-events#day-counter) instead in a List and Day Cards.
`progress_bar_height` and `progress_bar_width` change its size. Month has none.

**→ [Events in the configuration reference](/reference/configuration#events)**, and
[Days & Events](/reference/configuration#days-events).
