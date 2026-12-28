# Birthdays & Holidays

The next 60 days of birthdays and holidays, for a dashboard section or a pop-up: whose birthday is next, how old they turn, and when the next break starts and ends. The ages come from the calendar entries, with nothing to set up on the card.

## 🖼️ See It

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_birthdays_and_holidays.png" alt="A list card showing two months of birthdays and holidays under a header with a search button, the title Coming Up as a small label over the month, and arrows to page: each birthday with a cake emoji and the age after the name, each holiday with a party emoji, a countdown in days under every one still to come, a holiday of several days showing when it ends, dates without a month name, and a thin rule labeled Nov 2026 or Dec 2026 where a new month starts" width="600"><br>

Birthdays in pink, holidays in teal, and a rule where one month ends.

## 📋 Copy the Card

Replace the two `calendar.*` ids with your own birthday and holiday calendars. The card is built for birthdays stored as all-day events that repeat every year, each with the birth year in its description as `YEAR=1990`. It adds the age to the title, `(36)` in 2026 and `(37)` in 2027, with nothing to edit. The age is the card's own addition, so the popover a tap opens shows the title without it. For a read-only contact calendar that writes a birth year in its own format — such as mailbox.org in the description or Nextcloud in the title — add [`year_pattern`](/features/event-content#reading-birth-years-from-a-read-only-calendar) on that calendar entry; a contact calendar that carries no birth year at all, as Google's does, shows without an age.

```yaml
type: custom:calendar-card-pro
config_version: 8
title: Coming Up
days_to_show: 60
show_countdown: true
countdown_exact_days: true
show_single_allday_time: false
show_month: false
month_separator_width: 1px
day_spacing: 4px
event_gap: 4px
vertical_line_width: 4px
tap_action:
  action: overlay
toolbar:
  show: true
  legend: false
  add_event: false
  refresh: false
  view_switcher: false
overlay:
  view: month
agenda:
  mode: column_list
  list:
    month_separator_label: true
profiles:
  - id: birthdays
    color: '#f06292'
    avatar: 🎂
    calendars:
      - entity: calendar.birthdays
        label: 🎂
        show_avatar: false
  - id: holidays
    color: '#26a69a'
    avatar: 🎉
    calendars:
      - entity: calendar.holidays
        label: 🎉
        show_avatar: false
```

The toolbar is there for its magnifier: a search answers _when is Clara's birthday?_ a year back or ahead, beyond the 60 days on screen. Search comes with the date navigation, so the arrows and a swipe page through the days too, and the title becomes a small label over the month. Every other toolbar control is turned off. See [Searching the Card](/features/header-toolbar#searching-the-card).

The toolbar names the first month, and each month after it opens under a rule with its name, so `show_month: false` takes the month out of every date without leaving a day unplaced. See [Naming the Month on Its Rule](/features/layout-appearance#naming-the-month-on-its-rule).

::: tip Build It in the Editor
[Quick Setup](/features/editor#quick-setup) in the visual editor builds this card on your own calendars: its layout, its look and its two colors, in order. Add the 🎂 and 🎉 yourself, as each calendar's own label: **Label Type** on its page, under **Name & Look**, offers text or an emoji, a tag, an icon, an image or several parts. Its profile's **Avatar** would lead the label, so **Show Avatar** beside it is off on both calendars here, and the label stands alone before each title.
:::

## 🧭 What It Adds

| Editor                             | YAML                                                                                                   | What it adds                                                                                                                                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Agenda › How It Opens › Date Range | `days_to_show: 60`                                                                                     | 60 days, about two months ahead; days with nothing on them stay hidden                                                                                                                                 |
| Event Appearance                   | `show_countdown`, `countdown_exact_days`, `show_single_allday_time: false`, `vertical_line_width: 4px` | How many days away each event still to come is, "in 36 days" rather than "in a month"; no "All day" line under a one-day event, while a holiday of several days still shows when it ends; a bolder bar |
| Size & Spacing                     | `month_separator_width: 1px`, `day_spacing: 4px`, `event_gap: 4px`                                     | A rule between months; days close together, each event with a bar of its own                                                                                                                           |
| Days · Size & Spacing              | `show_month: false`, `agenda` › `list` › `month_separator_label: true`                                 | The month's name on each rule, "Aug 2026", in place of the month on every date                                                                                                                         |
| Agenda › How It Opens              | `agenda` › `mode: column_list`                                                                         | On a wide card, the days run on in columns that scroll on, past the 60 days and back to birthdays gone by                                                                                              |
| Profiles                           | `label`, `show_avatar: false`, a profile's `color`                                                     | A 🎂 or 🎉 before each title, in its calendar's color                                                                                                                                                  |
| Card & Header › Toolbar            | `toolbar` with `legend`, `add_event`, `refresh` and `view_switcher` off                                | A search for any birthday or holiday a year back or ahead, and the arrows it comes with                                                                                                                |
| Taps & Refresh · Full Size         | `tap_action → action: overlay`, `overlay` › `view: month`                                              | A tap anywhere but on an event opens the card full size, with the birthdays and the breaks on a month                                                                                                  |

## 🔀 Adapt It

- **Fixtures & school terms.** A team's fixtures or a school's term dates are the same shape: add the calendar under a third profile, with an emoji label and a color of its own.
- **Two holiday calendars.** Two regions' public holidays share many days, and Home Assistant's Holiday integration writes each calendar's own name into every holiday's location, so even `filter_duplicates: true` shows a shared holiday twice. Add the second calendar and `filter_duplicates: ignore_location` to show it once, or `merge_locations` to show it once with both regions' names, which says whose holiday it is. See [Filtering Duplicate Events](/features/filtering#filtering-duplicate-events).
- **Anniversaries.** The same `YEAR=` marker counts the years since a wedding.
- **Countdowns only when close.** [`countdown_max_days: 14`](/features/event-content#countdowns-for-one-calendar) on the birthdays calendar counts down only the last two weeks to a birthday, and the holidays keep counting from 60 days out, for a break that needs planning.
- **One family calendar.** Where birthdays and holidays share a calendar, give it the 🎉 as its `label` and a [rule](/features/filtering#labels-colors-by-words) with `words: birthday` and the 🎂. The [Hallway Agenda](/guide/one-calendar-many-purposes#a-birthday-should-read-like-a-name) lists its family calendar twice instead, because its birthday entry also rewrites the title, which a rule does not.
- **Further ahead.** Raise `days_to_show`; the month rules keep a long list readable.
- **A gifts list.** A to-do list that keeps due dates, such as a Local To-do list of presents to buy, wrap or send, given a profile of its own that holds it under `todo_lists` with `label: 🎁`, puts each one on its due date among the birthdays. Its dates are the deadlines you set, such as wrapping Mia's present the day before her birthday, not the birthdays themselves. Add `show_completed: false` under `todos:` so a wrapped present leaves the list, and `views: [agenda, time_grid, month, year]` at the card's top level, which leaves the To-do view to full size, so the card draws no switcher of its own. See [On Calendar Days](/features/todos#on-calendar-days).
- **Days into a break.** `show_progress_bar: true` writes "Day 3 of 5" on a holiday of several days once it has begun, so the family can see how much of the break is left. Before it starts, the countdown stays. See [Day Counter](/features/multi-day-events#day-counter).

## 📚 Next Steps

- [Birthday Ages & Anniversary Counts](/features/event-content#birthday-ages-anniversary-counts) — how to write the marker, and what the card does with it
- [Countdown Display](/features/event-content#countdown-display) and [Counting in Days](/features/event-content#countdown-display) — the wording under each event
- [Week Numbers & Visual Separators](/features/layout-appearance#week-numbers-visual-separators) — the rule between months
- [Tapping an Event](/features/actions#tapping-an-event) — what the popover shows
- [Searching the Card](/features/header-toolbar#searching-the-card) — what the magnifier finds
- [Configuration Reference](/reference/configuration) — every option
