# Summary

A summary shows each day of the week ahead in a line or a few: who has what, when, and "+N" for
whatever has no room. It suits a small card, or a corner of a bigger dashboard, where a glance
should tell you what the days hold and a press shows the rest. On a card with a height of its own it
[scrolls on through the days](#scrolling-through-the-days).

## 📝 Each Day in Short Lines

The summary is a mode of the agenda, beside its list:

```yaml
type: custom:calendar-card-pro
config_version: 8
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

The date stands on one line too, "Wed 9". Its number is drawn at 20px unless `day_font_size` says
otherwise. A summary shows no weather forecast. The rules between days, `event_order` and paging are [List](/features/list-view)'s.

### Where a Month Begins

A line with the month's name, "Jan 2027", stands above the month's first day. Without a toolbar to name
it, the first month has one too. To have the month in the date instead:

```yaml
agenda:
  mode: summary
  summary:
    show_month: true
    month_separator_width: 0px
```

| Option                        | Type    | Default                       | Description                                              |
| ----------------------------- | ------- | ----------------------------- | -------------------------------------------------------- |
| `show_month`                  | boolean | `false`                       | The month under the weekday, on its first day            |
| `month_separator_width`       | string  | `1px`                         | Width of the line; `0px` draws none                      |
| `month_separator_color`       | string  | `var(--divider-color)`        | Its color                                                |
| `month_separator_label`       | boolean | `true`                        | The month's name on the line                             |
| `month_separator_label_color` | string  | `var(--secondary-text-color)` | The name's color; the line's own where you have set that |

These are a summary's own defaults. A value you wrote for the whole card or for all of `agenda` goes
before them, as everywhere.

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

In the visual editor it is **Lines per Day**, on Agenda's **How It Opens**, under **Modes**.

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

## 📜 Scrolling Through the Days

On a card with a set height, a summary fills it with days and scrolls on without an end, through the
coming days and back through the past ones:

```yaml
agenda:
  mode: summary
card_height: 480px
```

| Option                      | Type   | Default | Description                                                                                                                                        |
| --------------------------- | ------ | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agenda → summary → scroll` | string | `auto`  | `auto` fills a height the card is given with days and scrolls on through them. `off` shows the days of `days_to_show`, page by page, in any height |

In the visual editor it is **After These Days**, on Agenda's **How It Opens**, under **Days To Show**. Set it for
**Summary** in the bar at the top to leave the other modes as they are.

- **A set height** is a [`card_height`](/features/layout-appearance#card-dimensions-scrolling) or `height`, the rows
  chosen in a Sections dashboard's **Layout** tab, a panel view, or full size.
- **Only a height the card is given makes it scroll on;** a maximum just limits how tall its days make it. Without a set
  height a summary shows the days of `days_to_show`, on a phone as on a wide card.
- **A scroll comes to rest on a day,** so the first one in view is never cut.
- **The heading** names the month you are in. ‹ and › turn by as many as fit, **Today** comes back to where the card opens,
  and a day picked, or one a search found, goes to the top. A day picked that has nothing on it leads to the next one
  that has.
- **Where nothing comes for a year,** a line says how far the card looked, such as "No events found until
  December 2027". With `show_empty_days` the days go on. If a calendar couldn't be loaded there, the line names it
  instead, with **Retry**.

A card with `skip_first_events`, `latest_first` or a calendar's own `compact_events_to_show` keeps pages, and so
does one without the toolbar's [date navigation](/features/header-toolbar#paging-through-dates).

::: details Keys & Long Events

- **With the keyboard,** Tab goes to the days, where the arrow keys and Page Up and Page Down scroll. Home and End go to
  the first and the last day of the month, and Enter to the first event in view. Tab goes on through the events in view.
- **An event over several days** stands on the day it began, and once more where the card opens while it runs.
- **What is over today** is in "+N", as on a page. The days before list what they had.

:::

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

**→ [Agenda in the configuration reference](/reference/configuration#agenda)** — all its options, and
[what a summary leaves out](/reference/configuration#in-summary).
