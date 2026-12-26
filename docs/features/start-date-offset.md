---
title: Dynamic Start Date
---

# Dynamic Start Date with Relative Offsets

`start_date` is the first day the card shows. It is today unless you say otherwise: a fixed date, a day that moves along with
today, or the day in the page's address.

## 📅 Start Date Configuration

```yaml
start_date: start_of_week
days_to_show: 7
show_past_events: true
```

| Option       | Type   | Default | Description                                                                                                                                                 |
| ------------ | ------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `start_date` | string | today   | A date as `'2026-07-01'`, an expression such as `today+7` or `saturday`, or `url` for [the day in the page's address](#starting-on-the-day-in-the-page-url) |

::: warning Days Already Over
A List and Day Cards hide past events, so a start before today looks empty. Add `show_past_events: true`, as above. Grid and
Month show them anyway.
:::

### Relative Expression Syntax

An expression is a day, and what to add to it:

| Goal                                                  | Expression          |
| ----------------------------------------------------- | ------------------- |
| In three days                                         | `today+3`, or `+3`  |
| Yesterday                                             | `today-1`, or `-1`  |
| The first day of this week                            | `start_of_week`     |
| The first day of next week                            | `start_of_week+7`   |
| The next Monday to come, today included               | `monday`            |
| The Monday of the current week, even if it has passed | `start_of_week+mon` |
| This coming weekend                                   | `saturday`          |
| The weekend after this one                            | `saturday+7`        |
| Two weeks from next Tuesday                           | `tuesday+2w`        |

- **A number is days,** and with a `w` weeks. A weekday goes forward to that day, or back with a `-`, and stays where it is if
  it is that day already.
- **Weekdays** are English, in full or as `mon`, `tue` and so on, whatever the card's language.
- **`start_of_week`** goes by `first_day_of_week`.
- **Up to eight steps** can follow one another, and spaces and capitals don't matter. An expression the card can't read
  counts as today.

### Common Setups

**This week,** from its first day, is the example at the top. In Grid, a card too narrow for all seven days
[shows those around today](/features/grid-view#fitting-narrow-cards) instead. Day Cards do so with the
[toolbar](/features/header-toolbar) on, and turn into a List without it.

**The weekend:**

```yaml
start_date: saturday
days_to_show: 2
```

On Sunday this shows the next weekend already. If your week starts on Monday, `start_of_week+sat` keeps this one until Sunday
night.

**One card for each weekday,** side by side:

```yaml
start_date: start_of_week+mon # then +tue, +wed, +thu, +fri
days_to_show: 1
show_past_events: true
```

With a bare `monday`, a card would jump to next week as soon as its day is over.

## 🔗 Starting on the Day in the Page URL

`start_date: url` starts on the day named in the page's address, as in `?date=2026-12-22`. With it, a tap on a day can open a
view of that day. The card there, on a subview whose path is `day`:

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
start_date: url
days_to_show: 1
show_past_events: true
```

The card whose days you tap:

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

- **Without a date in the address** it is today. `url+1` is the day after, and `url-mon` the Monday on or before it,
  whatever `first_day_of_week` says. If your week starts on Sunday, use `url-sun`.
- **The card follows the address,** and the home button returns to its day. Paging doesn't change the address.
- **In the visual editor,** Start Date's **From the Page URL** writes `url`. Write `url+1` and the like under **Relative to
  Today**.

## 🕰️ Which Time Zone the Card Uses

The one your Home Assistant profile sets, as every other card. By default that is your device's; choose **Use server time
zone** there, and a tablet set to another zone shows Home Assistant's. It is on your user page, opened by your name at the foot
of the side menu, under **Localization** → **Time zone**, or before Home Assistant 2026.10 on the page itself.

Everything goes by it: which day is today, the times on the card, and those you enter for an event or a to-do.

::: details If the Card Stays on Your Device's Zone
Another zone needs the file `zone.js` beside the card. HACS installs it; after a
[manual installation](/guide/installation), check that you copied it.
:::

## 🔄 Dynamic vs. Fixed Date Ranges

A fixed date always shows the same days. An expression moves along with today. Either way, people can
[page](/features/header-toolbar#paging-through-dates) away from there, and the home button brings them back.

Month opens the month that holds the date, and its [Weeks](/features/month-view#weeks) the week that does. `today+1` and
`start_of_week` open this month and this week, since they are meant for the layouts of days.

**→ [Days & Events in the configuration reference](/reference/configuration#days-events)**
