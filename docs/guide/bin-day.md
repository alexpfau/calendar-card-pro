# Bin Day

One waste-collection feed, split so that each bin shows only its next pickup, in half a dashboard section. It answers one question: which bin goes out tonight?

## 🖼️ See It

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_bin_day.png" alt="A small list card titled Bin Day with the next pickup of four bins, nearest first: each bin's name in a pill of its color, led by a matching icon in a circle, and a countdown at the end of its line" width="386"><br>

Each bin's next pickup, nearest first, in the bin's own color.

## 📋 Copy the Card

Replace `calendar.trash_pickup` with your waste calendar and each `allowlist` with your feed's word for that bin. The card is built for a feed of all-day pickups, each titled with its bin's word in any capitalization: _🗑️ Recycling_ lands in the Recycling block and reads _Recycling_. `replace_pattern` removes the 🗑️ this feed puts before every title; match your own prefix, or drop it.

```yaml
type: custom:calendar-card-pro
config_version: 8
title: Bin Day
days_to_show: 42
show_countdown: once_per_day
show_single_allday_time: false
time_position: title
allday_badge: title
allday_badge_style: tinted
hide_when_empty: true
profiles:
  - id: trash_pickup
    color: '#78909c'
    calendars:
      - entity: calendar.trash_pickup
        label: mdi:trash-can
        show_avatar: false
        allowlist: Trash
        replace_pattern: '🗑️ '
        allday_expires_at: '10:00'
        compact_events_to_show: 1
      - entity: calendar.trash_pickup
        color: '#f9a825'
        label: mdi:recycle
        show_avatar: false
        allowlist: Recycling
        replace_pattern: '🗑️ '
        allday_expires_at: '10:00'
        compact_events_to_show: 1
      - entity: calendar.trash_pickup
        color: '#1e88e5'
        label: mdi:newspaper-variant-outline
        show_avatar: false
        allowlist: Paper
        replace_pattern: '🗑️ '
        allday_expires_at: '10:00'
        compact_events_to_show: 1
      - entity: calendar.trash_pickup
        color: '#43a047'
        label: mdi:leaf
        show_avatar: false
        allowlist: Organic
        replace_pattern: '🗑️ '
        allday_expires_at: '10:00'
        compact_events_to_show: 1
```

A tap shows the entry's title as the card does, without the prefix. A waste-collection feed is usually read only; on a calendar that [allows editing](/features/actions#what-each-integration-allows), the title shows as stored, prefix included, once someone starts editing it.

## 🧭 What It Adds

| Editor                                    | YAML                                                                                                                                          | What it adds                                                                                                                                  |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Profiles › Which Events                   | one calendar in four blocks, `allowlist`, `compact_events_to_show: 1`, `allday_expires_at: '10:00'`                                           | Each bin's next pickup only, since the limit counts per block, not per calendar; gone at 10:00 on its day                                     |
| Profiles › Name & Look · Text Replacement | `label`, `color`, `show_avatar: false`, `replace_pattern`                                                                                     | A bin icon in a circle inside the bin's pill, with no avatar before it; the feed's prefix removed                                             |
| Event Appearance                          | `allday_badge: title`, `allday_badge_style: tinted`, `show_countdown: once_per_day`, `show_single_allday_time: false`, `time_position: title` | The bin's name in a pill of its color; "tomorrow" instead of "All day", at the end of the pill's line, once on a day two bins go out together |
| Agenda › How It Opens, Which Events       | `days_to_show: 42`, `hide_when_empty`                                                                                                         | Six weeks ahead, so a monthly bin still shows once today's is gone; no pickups, no card                                                       |

## 🔀 Adapt It

- **More kinds of bin.** A pickup that no `allowlist` matches is left out. Add a block for it, or a catch-all with `blocklist: 'Trash|Recycling|Paper|Organic'`.
- **A later truck.** Move `allday_expires_at` to the time your bins are usually emptied.
- **In Grid or Month,** a bin stays on its day, dimmed from that time on. In Grid, several of them on a day then fold into one line, such as "+4 more".
- **The general pattern.** One calendar split into blocks with filters of their own is how the [Hallway Agenda](/guide/one-calendar-many-purposes#calendars-event-blocks) handles a whole family's calendars.

## 📚 Next Steps

- [Entity-Level vs. Global Event Limits](/features/list-view#entity-level-vs-global-event-limits) — a limit for each block
- [Retiring All-Day Events During the Day](/features/filtering#retiring-all-day-events-during-the-day) — when a pickup leaves the card
- [Repeated Countdowns](/features/event-content#repeated-countdowns) — one "tomorrow" for two bins on the same day
- [Text Replacement](/features/filtering#text-replacement) and [The All-Day Badge](/features/event-content#the-all-day-badge) — the prefix and the pill
- [Configuration Reference](/reference/configuration) — every option
