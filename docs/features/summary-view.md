# Summary View

A summary shows each day of the week ahead in a line or a few: who has what, when, and "+N" for
whatever has no room. It suits a small card, or a corner of a bigger dashboard, where a glance
should tell you what the days hold and a press shows the rest.

## 📝 Each Day in Short Lines

The summary is a mode of the agenda, beside its list:

```yaml
type: custom:calendar-card-pro
profiles:
  - name: Anna
    calendars:
      - calendar.anna
  - name: Ben
    calendars:
      - calendar.ben
days_to_show: 7
agenda:
  mode: summary
```

On a card with a toolbar everyone can also pick it for their own device, in
[the menu beside the date](/features/header-toolbar#choosing-how-a-layout-is-drawn). To leave it out
there, write `modes: [list, day_cards]` under `agenda:`.

Each event is one short piece of its day's line, in the day's order:

- **Whose it is** comes first, as the profile's avatar. An event of several people carries all of
  theirs.
- **Its time** is when it starts, "until 17:00" on the last day of an event that began earlier, and
  **Now** in front of it while it runs.
- **An all-day event** is a pill, in the style `allday_badge_style` names.
- **An event over several days** stands [once](#events-over-several-days), with its end: "Weekend at
  the lake until Sun, Dec 13".
- **A to-do** has its ring in front, and turns the overdue color once it is overdue.
- **To-dos overdue from earlier days** are counted at the end of today's items, such as **⊙ 7**, just
  before "+N", on the last line where the day takes several. A press opens them.

A title too long for its line is cut, the longest one first, and ends after a whole word where that
costs little. A calendar's label longer than a short word or two is cut as well.

The date stands on one line too, "Wed 9", with the month named on its first day, and on the card's
first day where no toolbar names it. Its number is drawn at 20px unless `day_font_size` says
otherwise. A summary shows no weather forecast. The rules between days, `event_order` and paging are [List](/features/list-view)'s.

## 🔢 How Many Lines a Day Takes

One line is the default. Two or three show more of a busy day, and a quiet one stays as short as it
is:

```yaml
agenda:
  mode: summary
  summary:
    lines: 2
```

| Option                     | Type   | Default | Description                                                                          |
| -------------------------- | ------ | ------- | ------------------------------------------------------------------------------------ |
| `agenda → summary → lines` | number | `1`     | The most lines a day takes: `1`, `2`, `3`, or `0` for as many as all its events need |

In the visual editor it is **Lines per Day**, on Agenda's Which Events under **Modes**.

- **What stays when there is no room.** A birthday first, then the appointment that is on or comes
  next, then the rest of the day in its order: trips, the bins, later events. Whatever
  stays stands in the day's order, all-day events ahead. With
  [Now & Next](/features/event-content#now-next) on, the lines above already name what is on, so
  the one that comes next is kept.
- **What runs for more than a week,** such as school holidays, stands behind the rest of its day
  and only takes room the others leave. A trip from Saturday noon to the next Saturday noon is a week.
- **A birthday** is an all-day event of one day that repeats every year, is on Google's Birthdays
  calendar, or has [a year the card knows](/features/event-content#birthday-ages-anniversary-counts). A
  CalDAV calendar doesn't say what repeats, so give its birthdays their year. An event whose title
  the card hides, as a private calendar's, never counts as one.
- **On a narrow card** the date moves above its events. With large text there, a trip's day gives way
  before a time does, and a time before a title.
- **Between a day's lines** the room is `event_gap`, and above and below them `event_spacing`.

## 🧳 Events Over Several Days

A trip or a school break stands once, as in [List](/features/multi-day-events), so it doesn't take a
place on every line for days:

- **On its first day on the card,** with its end: "Ski trip until Sat, Dec 12".
- **On a later day where that one is full,** the first with room, with both its dates: "Ski trip Dec
  10 – 12". It takes only room that day has left. A trip that begins at a time of day stays on the day
  someone leaves.
- **Behind "+N" on its first day** otherwise.

Its other days say what a free day says where nothing else is on. Opening one still lists the trip.

To have it on every day it covers, each saying "Day 2 of 3", turn on `split_multiday_events` for the
summary, for the agenda, for the whole card or for one calendar:

```yaml
agenda:
  mode: summary
  summary:
    split_multiday_events: true # default: false
```

## ➕ What "+N" Opens

"+3" counts everything of the day its lines leave out: more events, to-dos, and events that have
already ended. What a calendar's own limit or `skip_first_events` leaves out isn't counted, as in List. A press opens the whole day in a panel. A day whose events are all over stays on the
card and reads "3 ended" instead.

A press on the date [opens the day](/features/actions#opening-a-day) with its hours, and with Back
to the summary.

Each event and to-do is pressed on its own, as everywhere on the card, and opens its
[details](/features/actions#event-details) unless `event_tap_action` says otherwise.

## 🚫 Options That Do Nothing in Summary View

A line has room for whose, when and what. These options have no effect in a summary, and count again
once the card draws another layout:

| Options                                                                                                                                                | In Summary View                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `weather`                                                                                                                                              | A summary draws no forecast; List, Columns and Grid do                                       |
| `lanes`, `lane_separator_width`, `lane_separator_color`, `min_lane_width`, `lanes_fallback`                                                            | Everyone shares the day's line, each event led by its avatars                                |
| `compact_days_to_show`, `compact_events_to_show`, `compact_events_complete_days`, `compact_card_height`, `compact_card_max_height`                     | `lines` keeps a day short, and "+N" opens the rest. A calendar's own limit still counts      |
| `show_location`, `show_location_allday`, `remove_location_country`, `location_color`, `location_font_size`, `location_icon_size`, `location_max_lines` | An event's details show its place                                                            |
| `show_description`, `show_description_allday`, `description_color`, `description_font_size`, `description_icon_size`, `description_max_lines`          | An event's details show its description                                                      |
| `time_position`, `time_icon_size`, `time_max_lines`, `show_end_time`, `show_duration`, `show_single_allday_time`                                       | The time is the start, before the title                                                      |
| `allday_badge`                                                                                                                                         | An all-day event is always a pill; `allday_badge_style` and `allday_badge_color` still apply |
| `show_countdown`, `show_countdown_allday`, `countdown_max_days`, `countdown_exact_days`, `show_time_left`                                              | There is no room for a countdown                                                             |
| `show_progress_bar`, `progress_bar_color`, `progress_bar_height`, `progress_bar_width`                                                                 | **Now** marks what is running                                                                |
| `title_max_lines`, `scroll_long_titles`, `event_icon_vertical_alignment`                                                                               | A title is one line, cut where it has to be                                                  |
| `today_indicator_position`                                                                                                                             | The indicator stands between the weekday and the number                                      |
| `day_line`                                                                                                                                             | To-dos stand on the line, among the events                                                   |

Both options of a summary are under
[Summary Options](/reference/configuration#summary-options) in the reference.
