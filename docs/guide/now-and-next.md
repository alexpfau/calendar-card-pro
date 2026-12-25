# Now & Next

A small tile with no title and no toolbar, for the top of a phone dashboard: what is on now, and what comes next? It shows today and tomorrow, four events at a time until you tap it.

## 🖼️ See It

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_now_and_next.png" alt="Two phone screenshots in dark mode: the compact card showing the next four events with their faces, each in its calendar's color: Leo's two-day daycare closure, Anna's parcel collection under way with five minutes left, a countdown on the playdate, and tomorrow's zoo trip with tomorrow written on it; and the same card tapped open, adding the haircut that follows"><br>

Collapsed on the left, tapped open on the right.

## 📋 Copy the Card

Replace the `calendar.*` ids with your own calendars and each `person.*` with someone from **Settings → People**. The colors are the [Family Hub](/guide/family-calendar)'s, so a phone and the wall say the same thing.

```yaml
type: custom:calendar-card-pro
days_to_show: 2
filter_duplicates: true
duplicate_accent_color: '#ffb74d'
show_empty_today: true
show_countdown: once_per_day
show_time_left: true
show_location: false
show_end_time: false
event_gap: 4px
tap_action:
  action: expand
event_tap_action:
  action: none
event_hold_action:
  action: details
list:
  compact_events_to_show: 4
  split_multiday_events: false
config_version: 7
profiles:
  - id: anna
    color: '#ff6c92'
    person: person.anna
    calendars:
      - calendar.anna
  - id: ben
    color: '#03a9f4'
    person: person.ben
    calendars:
      - calendar.ben
  - id: leo
    color: '#66bb6a'
    person: person.leo
    calendars:
      - calendar.leo
  - id: family
    color: '#ffb74d'
    calendars:
      - entity: calendar.family
        show_avatar: false
```

::: tip Tap the Card to See the Rest
Nothing on the card says that more events are waiting. Tap it to see them all, and tap again to fold it back.
:::

::: tip Build It in the Editor
[Quick Setup](/features/editor#quick-setup) in the visual editor builds this card on your own calendars: its layout, its look and its colors, in order. The people above are this family's: link each profile to someone of your own with **Home Assistant Person** on its page, or give it an **Avatar**: a picture, letters, an icon or an emoji. A calendar's own label, from **Label Type** on its page under **Name & Look**, follows the avatar, and **Show Avatar** there leaves the avatar out, as the Family calendar does.
:::

## 🧭 What It Adds

| Editor                     | YAML                                                                                                                                | What it adds                                                                                                                                                                 |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| List › Which Events        | `days_to_show: 2`, `show_empty_today`, `filter_duplicates`, `list` › `compact_events_to_show: 4` and `split_multiday_events: false` | Today and tomorrow, four events until tapped; a free today still says so; a shared plan appears once, and so does a closure over both days                                   |
| Taps & Refresh             | `tap_action: expand`, `event_tap_action: none`, `event_hold_action: details`                                                        | A tap shows the rest, another folds it back; a hold opens an event                                                                                                           |
| Event Appearance           | `show_countdown: once_per_day`, `show_time_left`, `show_location: false`, `show_end_time: false`                                    | "in 2 hours", and "tomorrow" once rather than on every row of the day; "1 hr, 20 min left" on a running event; only the start time under each title                          |
| Size & Spacing · Calendars | `event_gap: 4px`, each profile's `person` and `color`, `duplicate_accent_color`                                                     | Separate bars; a face and a color per [profile](/features/people), and a plan they share in gold, as on the [Family Hub](/guide/family-calendar#gold-means-the-whole-family) |

::: info Tap to Expand, Hold for an Event
By default a tap on an event opens it, and wins over the card's tap. Events cover most of this card, so most taps would open an event instead of expanding it; `event_tap_action: none` turns that off. [`event_hold_action: details`](/features/actions#holding-an-event) opens an event on a hold instead, so a tap anywhere still expands. From the keyboard, the card's first Tab stop expands it, and Enter on an event opens that event.
:::

## 🔀 Adapt It

- **More or fewer at a glance.** Change `compact_events_to_show` inside `list:`. A tap always shows everything in `days_to_show`.
- **A tile that holds still.** `compact_card_height: 240px` inside `list:` keeps the folded tile one height whatever its events, so the cards under it stay where they are. Choose a height that holds your four events, or they scroll inside it; a tap still opens it to every event. See [Compact & Expanded Heights](/features/list-view#compact-expanded-heights).
- **Only timed events.** [`event_type: timed`](/features/filtering#separating-all-day-from-timed-events) keeps all-day events off the tile, so a closure or a birthday never takes one of its four rows. Show them on another card, since this one then never will.
- **Icons instead of faces.** A profile's `avatar` can also be an emoji, an `mdi:` icon or one or two letters. See [Name, Color & Avatar](/features/people#name-color-avatar).

## 📚 Next Steps

- [Expandable Calendar Card](/features/actions#expandable-calendar-card) — compact mode and the expand action
- [Compact Mode & Event Limits](/features/list-view#compact-mode-event-limits) — card-wide and per-calendar limits
- [Countdown Display](/features/event-content#countdown-display) and [Repeated Countdowns](/features/event-content#repeated-countdowns) — the event options
- [Configuration Reference](/reference/configuration) — every option
