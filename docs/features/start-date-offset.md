---
title: Dynamic Start Date
---

# Dynamic Start Date with Relative Offsets

`start_date` sets the first day the card shows, today unless you say otherwise. It can name a
fixed date, move the window a few days ahead or back, start it on the first day of this week,
jump to the coming weekend, or take the day from the page URL, and a relative start moves on by
itself as the days pass.

## 📅 Start Date Configuration

`start_date` takes a fixed date or an expression relative to today, or relative to
[the day in the page URL](#starting-on-the-day-in-the-page-url). Each fence below shows one value,
with the others commented out:

| Option       | Type   | Default | Description                                                                                                                                            |
| ------------ | ------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `start_date` | string | Today   | The first day the card shows: a fixed date (`YYYY-MM-DD`), a relative expression such as `today+7` or `saturday`, or `url` for the day in the page URL |

- **Fixed dates**: Use a specific date in YYYY-MM-DD format. A date in the past needs
  `show_past_events: true` in list and column view, or its finished events are hidden.

  ```yaml
  start_date: '2025-07-01' # Always start from July 1st, 2025
  show_past_events: true
  ```

- **Relative date expressions**: Use dynamic offsets relative to the current date

  ```yaml
  start_date: 'today+7' # Always show events starting 7 days in the future
  # start_date: '+3' # Shorthand for today+3 (3 days from today)
  # start_date: 'today-2' # Show events starting from 2 days ago
  # start_date: '-1' # Shorthand for today-1 (yesterday)
  ```

- **Week anchors**: Start from the first day of the current week

  ```yaml
  start_date: 'start_of_week' # First day of this week - Monday or Sunday, per first_day_of_week
  # start_date: 'start_of_week+7' # First day of next week
  # start_date: 'start_of_week-7' # First day of last week
  ```

- **Weekday names**: Jump to the next occurrence of a given weekday

  ```yaml
  start_date: 'saturday' # The next Saturday (today counts, if today is Saturday)
  # start_date: 'today+sat' # Same thing, written explicitly
  # start_date: 'monday+1w' # One week after that Monday
  ```

### Relative Expression Syntax

Relative expressions are built from an **anchor** followed by up to eight **operators**:

```text
<anchor>[<operator>...]

anchor    today | start_of_week | <weekday> | url
operator  +N | -N        move N days
          +Nw | -Nw      move N weeks
          +<weekday>     move forward to that weekday (stays put if already on it)
          -<weekday>     move back to that weekday (stays put if already on it)
weekday   monday | tuesday | ... | sunday   (or mon, tue, wed, thu, fri, sat, sun)
```

Expressions are case-insensitive, spaces are ignored (`start_of_week + 7` works), and the
keywords are always English so a card does not change meaning when `language` changes.

Month opens today's month for `today+1` (or `+1`) and `start_of_week`, however they are written,
so `Today + 1` opens the same month as `today+1`. Every other expression opens the month holding
the date it resolves to. See [Dynamic vs. Fixed Date Ranges](#dynamic-vs-fixed-date-ranges).

`url` is the day the page URL names, or today where it names none; see
[Starting on the Day in the Page URL](#starting-on-the-day-in-the-page-url).

A bare number is **always days**, never weeks — `monday+1` is Tuesday, and `monday+1w` is the
following Monday. A bare weekday is shorthand for `today+<weekday>`.

| Goal                                                  | Expression          |
| ----------------------------------------------------- | ------------------- |
| The next Monday to come, today included               | `monday`            |
| The Monday of the current week, even if it has passed | `start_of_week+mon` |
| This coming weekend                                   | `today+sat`         |
| The weekend after this one                            | `today+sat+7`       |
| Two weeks from next Tuesday                           | `tuesday+2w`        |
| The week holding the day the page URL names           | `url-mon`           |

::: warning Pair This With show_past_events
`start_of_week` resolves to a past date for most of the week. In the list and column views
`show_past_events` defaults to `false`, so what has already finished on the earlier days is
hidden: a timed event once it ends, and an all-day event from midnight after its last day. That
can make the start of the week look empty, so pair `start_of_week` with `show_past_events: true`
there to see the full week. Grid view shows past events by default and needs nothing.
:::

With fewer than seven days, a `start_of_week` card's date navigation pages from week to week, so
`days_to_show: 5` from Monday shows the next Monday to Friday rather than the weekend; see
[Paging Through Dates](/features/header-toolbar#paging-through-dates).

When using `start_date` with `days_to_show`, the calendar shows that number of days starting from the specified date. A layout can set its own count in its block ([Showing a Different Number of Days in Each Layout](/features/layouts#showing-a-different-number-of-days-in-each-layout)), and Columns and Grid may draw fewer on a narrow card:

```yaml
start_date: '2025-07-01'
days_to_show: 14 # Shows July 1-14, 2025
show_past_events: true # the range is in the past
```

```yaml
start_date: '+7' # One week from today
days_to_show: 7 # Shows a 7-day window starting one week from today
```

If an expression is malformed — `start_of_week+xyz`, say — the card logs a warning and falls back to today rather than rendering an empty view.

### Common Setups

**A rolling "this week" view** — pinned to the first day of the current week, so the window stays aligned to the calendar instead of sliding forward a day at a time:

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
start_date: 'start_of_week'
days_to_show: 7
show_past_events: true # otherwise the days already gone look empty
```

Swap the anchor for `start_of_week+7` to get next week, or `start_of_week-7` for last week. Nothing else changes.

In column or grid view, a card too narrow for all seven days starts at today rather than at the start of the week, and reaches back only once too few days are left in the week to fill it — see [Fitting Narrow Cards](/features/grid-view#fitting-narrow-cards).

**A weekend view** — jumps ahead to the coming Saturday and shows both weekend days:

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
start_date: 'today+sat'
days_to_show: 2
```

`today+sat` rolls forward to the next Saturday once Saturday has passed, so on Sunday the card already points at the following weekend. With `first_day_of_week: monday`, use `start_of_week+sat` instead to keep the current weekend on screen through Sunday night.

**One card per weekday** — a row of single-day cards that stays in Monday-to-Friday order all week:

```yaml
start_date: 'start_of_week+mon' # then +tue, +wed, +thu, +fri
days_to_show: 1
show_past_events: true # otherwise a day already gone looks empty
```

Anchor each card to `start_of_week`. With bare `monday`…`friday`, each card rolls over to next week the moment its day passes, so on a Wednesday the Monday and Tuesday cards already show next week: the row runs 17, 18, 12, 13, 14 instead of 10, 11, 12, 13, 14.

## 🔗 Starting on the Day in the Page URL

`start_date: url` starts the card on the day the page URL names, as `?date=2026-12-22`. Pair it
with a [`day_tap_action`](/features/actions#running-another-action-from-a-day) that navigates
there, and a tap on a day opens a view of that day.

On the view the tap opens, here a subview whose path is `day`:

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
start_date: url
days_to_show: 1
show_past_events: true # a past day otherwise hides what has finished
```

On the card whose days you tap, on any view of the same dashboard:

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
view: month
day_tap_action:
  action: navigate
  navigation_path: /family-calendar/day?date={date}
```

- `?date=` takes a date as `YYYY-MM-DD`, which is how `{date}` writes it. Where the URL names no
  day, `url` stands for today, so the card starts on today and `url+1` on tomorrow. Where it
  names one that is not a real date, such as `2026-02-30`, it does the same and logs a warning.
- `url` takes the operators `today` does: `url+1` starts on the day after, and `url-mon` on the
  Monday of its week, so a week view opened with no date shows this week.
- The card follows the URL. A tap on another day, or the browser's back and forward buttons,
  move it to the day the URL names now. After paging with the
  [date navigation](/features/header-toolbar#paging-through-dates), the home button returns to
  that day.
- Month opens the month holding the day, and each layout's own `days_to_show` counts from it.
- In the visual editor, Start Date's **From the Page URL** writes `start_date: url`. Write
  `url+1` and the like under **Relative to Today**.

::: details More About the Page URL

- Every card on the page that uses `url` reads the same day.
- Paging never changes the URL, so a reload opens on the URL's day again.
- Home Assistant keeps the query string when you switch views from the tab bar, so a card using
  `url` on the next view reads the same day.
- `first_day_of_week` does not change where a `url` start date lands; use `url-mon` or `url-sun`
  for the week that holds the day.

:::

## 🕰️ Which Time Zone the Card Uses

The card reads its days and times in the time zone your Home Assistant profile sets, as every
other card does. Its **Time zone** setting is your device's own zone by default; choose
**Use server time zone** there, and a tablet in another zone shows the card in Home Assistant's.
To find it, open your user page by your name at the bottom of Home Assistant's side menu, then
**Localization** → **Time zone**. Before Home Assistant 2026.10, it is on the user page itself.

That zone decides which day is today and which day each event falls on, the times the card
prints, the rows Grid draws them on and the line marking now, the weeks Month draws, the
countdowns, the days and times you enter when adding or editing an event, a to-do's due date and
time, and the hours of a [`time` condition](/features/core-settings#showing-a-calendar-under-conditions)
and of a calendar's [time window](/features/filtering#showing-events-that-start-at-certain-hours). The card changes
along with the setting, without a reload.

- The card reads Home Assistant's zone from a file of its own, `zone.js`, which it fetches only
  when that zone is not your device's. HACS installs it with the card; a manual install needs it
  beside the card (see [Installation](/guide/installation)). Without it the card stays on your
  device's zone and says so in the browser's console, while a `time` condition still reads Home
  Assistant's, as Home Assistant's own conditions do.

::: details When the Card Uses Another Zone

- Where your device reports a time zone Home Assistant does not recognize, Home Assistant uses
  its own zone even on the default setting, and so does the card.
- Where your browser does not know Home Assistant's zone, the card uses your device's.
- An event you are adding or editing when the setting changes closes without being saved, since
  the times you entered were read in the other zone.

:::

## 🔄 Dynamic vs. Fixed Date Ranges

- **Fixed date range**: Using a specific date for `start_date` creates a static calendar view that always shows the same range
- **Dynamic date range**: Using relative offsets creates a "floating" window that automatically adjusts as time passes
- **The page URL's day**: `url` stays on the day the URL names, as a fixed date does, and moves on
  with today, as a relative one does, only where the URL names none

Either way, `start_date` sets the days the card opens with. The toolbar's
[date navigation](/features/header-toolbar#paging-through-dates) can page away from them,
and its home button always returns to them, today or not.

Month shows a whole month: the month holding the date, fixed or relative, or today's month for
Tomorrow (`today+1` or `+1`) and `start_of_week`, in any case and with any spaces. A narrow month opens with that day selected. See
[The Six Weeks](/features/month-view#the-six-weeks). With `month → start: week` it shows the
coming weeks from the week holding the date instead, or from today's week for those two; see
[The Coming Weeks](/features/month-view#the-coming-weeks).

`start_date` is a core option — see [Days & Events in the configuration reference](/reference/configuration#days-events).
