# Filtering & Text Replacement

Which of a calendar's events the card shows, how some of them look, and what they say. All of it is set on the calendar, under
its [profile](/features/people), except duplicates, which are the whole card's.

## 🔍 Event Filtering

In the visual editor, a calendar's filters are under **Which Events** on its page, where you type plain words, one by one. In
YAML they are regular expressions: `|` stands between alternatives, and capitals don't matter.

### Filtering by Event Name

```yaml
profiles:
  - calendars:
      - entity: calendar.work
        blocklist: 'Private|Conference' # hides these
      - entity: calendar.personal
        allowlist: 'Birthday|Anniversary' # shows only these
```

With both on one calendar, an event must fit the `allowlist` and not the `blocklist`. `allowlist: Trash` with
`blocklist: canceled` shows "Trash collection", but not "Trash collection canceled". Filters read the event as it is in
the calendar, not as you [replace its text](#text-replacement) on the card.

::: details When a Filter Does Nothing
A pattern the card can't read, such as `Lunch (`, is ignored, as if you hadn't written it. The visual editor points it out.
:::

### Matching the Location or Description Instead

`filter_field` has both lists read another field, `title`, `location` or `description`:

```yaml
profiles:
  - calendars:
      - entity: calendar.work
        filter_field: location
        blocklist: 'zoom\.us'
```

An event without that field fits nothing: an allowlist leaves it out, and a blocklist keeps it.

### Matching Whole Words

With a short word such as `T`, you want "T: Dentist" and not "Tennis":

```yaml
profiles:
  - calendars:
      - entity: calendar.family
        allowlist: T
        filter_match: start
```

| `filter_match` | `T` fits                               |
| -------------- | -------------------------------------- |
| `anywhere`     | "T: Dentist", "Lunch with T", "Tennis" |
| `whole_words`  | "T: Dentist", "Lunch with T"           |
| `start`        | "T: Dentist"                           |

`anywhere` is the default, and right for a language written without spaces. If you wrote a pattern of your
own, look at the card after changing this: a few, such as `\-`, work with `anywhere` alone and are ignored otherwise. In the visual editor it is **Match Words**.

### Separating All-Day From Timed Events

`event_type` keeps one kind: `timed`, `all_day`, or `all`, the default. It can stand at the top level for the whole card. Listed
twice, a calendar shows its two kinds in two looks:

```yaml
profiles:
  - calendars:
      - entity: calendar.family
        event_type: all_day
        color: '#9e9e9e'
      - entity: calendar.family
        event_type: timed
        color: '#1e88e5'
```

In the visual editor, [**Split This Calendar**](/features/editor#split-this-calendar) does this in one step.

### Retiring All-Day Events During the Day

The truck comes in the morning, so collection day can go at ten rather than at midnight:

```yaml
profiles:
  - calendars:
      - entity: calendar.waste_collection
        allday_expires_at: '10:00'
```

Write the time in quotes; one the card can't read is midnight. It counts on the event's last day, or on each of its days where
[every day is an event of its own](/features/multi-day-events).

A List and Day Cards hide past events by themselves, so there it is gone. Grid, Month and Year keep it, dimmed like any other
event that is over. In Grid, several of them on a day [fold into one line](/features/grid-view#all-day-events), such as
"+4 more". To have them gone from Grid and Month too, add `show_past_events: false` to the card.

Where [several calendars share the event](#filtering-duplicate-events), the latest of their times on its last day counts.

### Showing a Calendar on Weekdays Only

`days_of_week` keeps `weekdays` or `weekends`:

```yaml
profiles:
  - calendars:
      - entity: calendar.school_holidays
        days_of_week: weekdays
        split_multiday_events: true
```

::: tip To Hide the Weekend Itself
This leaves out a calendar's events, and Saturday and Sunday stay on the card. For Monday to Friday alone, in Day Cards, Grid
or a List:

```yaml
start_date: start_of_week+mon
days_to_show: 5
```

The arrows then turn from week to week. Month and Year always show weekends; you can only
[shade them](/features/month-view#shading-the-weekend-today).
:::

**Which days are the weekend** comes from the country set in Home Assistant, under **Settings → System → Home information**.
Everything about weekends on the card goes by it, its shading and colors too.

::: warning Long Events in a List
In a List a long event stands on its first day alone. If that is a Saturday, `weekdays` hides all of it, unless you add
[`split_multiday_events: true`](/features/multi-day-events), as here.
:::

::: details Without a Country
Home Assistant's language decides then: Friday and Saturday for Arabic and Hebrew, Friday for Persian, Sunday for Hindi,
Malayalam, Tamil and Telugu, and Saturday and Sunday for every other.
:::

### Showing Events That Start at Certain Hours

```yaml
profiles:
  - calendars:
      - entity: calendar.volunteer_shifts
        starts_after: '16:00'
```

- **`starts_after`** keeps events that start then or later, and **`starts_before`** those that start earlier. Use one or both.
- **Past midnight:** `starts_after: '22:00'` with `starts_before: '06:00'` keeps the night. `starts_before: '24:00'`, or `'00:00'`, is
  the end of the day, and the same time in both filters nothing.
- **All-day events** always show. Add `event_type: timed` to leave them out, on all but one entry if you list the calendar
  once for the morning and once for the evening.

Write the times in quotes. A time the card can't read turns the whole filter off. It goes by the [time zone the card shows](/features/start-date-offset#which-time-zone-the-card-uses).

### Filtering Duplicate Events

An event in several calendars is drawn once:

```yaml
filter_duplicates: true
```

| `filter_duplicates` | Two events are the same with                |
| ------------------- | ------------------------------------------- |
| `false`             | never. The default                          |
| `true`              | the same title, start, end and location     |
| `ignore_location`   | the same title, start and end               |
| `merge_locations`   | the same, and the row lists their locations |

- **The first calendar wins:** the row has the look of the one listed first, and the faces of everybody whose it is. A copy
  that a filter hides doesn't count.
- **Titles are compared as they are in the calendar,** not as you replace them.
- **`ignore_location`** suits public holidays of two regions, which Home Assistant gives each region's name as the location.
- **Its [details](/features/actions#event-details)** name every calendar, to change or delete one copy.
- **A private copy** is never merged with one that isn't.
- **Each copy is judged by itself,** so an event can be shared on some days and not on others, where a calendar's filter leaves
  some out. The locations are listed as each calendar would show them, and its
  details name all of them.
- **Whether it stands on every day** in a List is up to the calendar listed first, too.

::: warning If Events Go Missing
Two events that only look alike are one for the card, in the same calendar too. Set it to `false` to see whether that is why.
:::

### Labeling & Coloring Shared Events

An event that is in the calendars of several profiles shows their [avatars](/features/people#avatars-before-a-title), three at most and then "+2". `duplicate_accent_color` gives
it a color of its own as well:

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_shared_event_color.png" alt="One calendar's events in pink and another's in blue, with the events both calendars share drawn in gold and led by both people's faces, overlapping" width="600"><br>

```yaml
filter_duplicates: true
duplicate_accent_color: '#ffb74d'
```

Different [labels](/features/core-settings#choosing-how-a-label-is-read) of its calendars stand side by side too. In a [lane](/features/lanes#shared-events), the event stands in everybody's lane instead, in their color.

### Labels & Colors by Words

`rules` give events a label and a color by the words in their titles: a swimmer before every swim practice, green on
collection day.

```yaml
profiles:
  - name: Family
    calendars:
      - entity: calendar.family
        label: 👪
        rules:
          - words: swim
            label: mdi:swim
          - words: birthday
            label: 🎂
            color: '#e91e63'
          - words: garbage|recycling
            label: mdi:trash-can
            color: '#43a047'
```

| Option  | Type           | Default        | Description                                                                                                  |
| ------- | -------------- | -------------- | ------------------------------------------------------------------------------------------------------------ |
| `words` | string         | -              | What the title must have, as in `allowlist`                                                                  |
| `match` | string         | `anywhere`     | `anywhere`, `whole_words` or `start`, as [above](#matching-whole-words)                                      |
| `label` | string or list | the calendar's | Any [label](/features/core-settings#choosing-how-a-label-is-read), in place of the calendar's; `[]` for none |
| `color` | string         | the calendar's | Its bar, tint and all-day pill                                                                               |

- **The first rule that fits counts,** so put the more exact ones first. A rule with words alone makes an exception.
- **They never hide an event.**
- **A private calendar** takes none, since a cake would say it all.

In the visual editor they are **Label & Color by Words**, on the calendar's page.

### Advanced Filtering Techniques

Where kinds of events differ in more than their look, list the calendar once for each, and once more for the rest:

```yaml
profiles:
  - calendars:
      - entity: calendar.family
        allowlist: birthday
        label: 🎂
        show_countdown: true
        replace_pattern: "'s birthday"
      - entity: calendar.family
        blocklist: birthday # everything else
```

Have the last one block all that the others allow, so that each event is in one of them alone. The
[Hallway Agenda](/guide/one-calendar-many-purposes) is built this way.

### Giving Teams Meetings Their Own Icon

The card does that by itself. To color online and in-person meetings apart too, split the calendar on its location:

```yaml
profiles:
  - name: Work
    calendars:
      - entity: calendar.work
        filter_field: location
        allowlist: 'Microsoft Teams'
        color: '#6264a7'
      - entity: calendar.work
        filter_field: location
        blocklist: 'Microsoft Teams'
        location_icon: mdi:office-building
```

### Hiding a Location That Is Really a Meeting URL

Split it the same way, and leave the line out where it is a link. The other events keep their rooms:

```yaml
profiles:
  - calendars:
      - entity: calendar.work
        filter_field: location
        allowlist: 'zoom\.us|teams\.microsoft\.com|meet\.google\.com'
        show_location: false
      - entity: calendar.work
        filter_field: location
        blocklist: 'zoom\.us|teams\.microsoft\.com|meet\.google\.com'
```

### Hiding Google Tasks Blended Into a Calendar

Google puts scheduled tasks into the calendar as events. Each has a link to the task in its description:

```yaml
profiles:
  - calendars:
      - entity: calendar.work
        filter_field: description
        blocklist: 'tasks\.google\.com/task/'
```

## ✏️ Text Replacement

Change what an event says on the card. The calendar stays as it is.

### What Each Combination Does

Two options say what is replaced, and by what.

| `replace_pattern` | `replace_with` | Result                     |
| ----------------- | -------------- | -------------------------- |
| set               | -              | What fits is taken out     |
| set               | set            | What fits is replaced      |
| -                 | set            | The whole text is replaced |

They change the title, or with `replace_field` the `location` or the `description`. Capitals don't matter, and every place
that fits is changed.

### Dropping a Prefix From Every Title

```yaml
profiles:
  - calendars:
      - entity: calendar.birthdays
        replace_pattern: 'Birthday of '
```

"Birthday of Ben" reads "Ben". The pattern is a regular expression, so `\[AUTO\] ` needs its backslashes, and a group can be
used again:

```yaml
profiles:
  - calendars:
      - entity: calendar.birthdays
        replace_pattern: 'Birthday of (.+)'
        replace_with: '$1 🎂'
```

### Hiding What an Event Is About

```yaml
profiles:
  - calendars:
      - entity: calendar.personal
        private: true
        replace_with: Busy
```

Every title reads "Busy". `replace_with` alone changes only the title: place and description still show, and whoever opens the
event to change it sees the real one. [`private: true`](/features/core-settings#keeping-a-calendar-private) keeps all of it off
the card.

### Replacing a Location That Is a Meeting URL

```yaml
profiles:
  - calendars:
      - entity: calendar.work
        replace_field: location
        replace_pattern: 'https://\S*zoom\.us/\S+'
        replace_with: Zoom call
```

An event without a location doesn't get one. If the words "Microsoft Teams" go, so does the Teams icon; name one with
`location_icon`.

### One Field Per Block

A calendar can have one of its texts changed. Listing it twice doesn't change two: every event is then drawn twice, or, with `filter_duplicates`, once with only the first
change. So choose the one that matters most.

**→ [A Profile's Calendars in the configuration reference](/reference/configuration#a-profiles-calendars)** — every option a
calendar takes.
