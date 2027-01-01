# Configuration Options

Every option of the card: its name, what it takes, what it is when you leave it out, and what it does.
The [feature pages](/features/) explain and show each one; the links here lead there.

A complete first card is on [Usage](/guide/usage), and each [Example Story](/reference/examples) is a
whole card to copy. The snippets on this page are parts of one. Coming from v7? The
[upgrade page](/guide/upgrading#where-each-old-line-went) says where each old line went.

## 🧭 How the YAML Is Laid Out

A card names its calendars under `profiles`, then the layout it opens in, then what differs from the
defaults. Each layout has a block, and each of its modes a block inside that:

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - name: Family
    calendars:
      - calendar.family
view: agenda
days_to_show: 5 # every layout
agenda:
  mode: day_cards
  show_location: false # every mode of Agenda
  list:
    days_to_show: 14 # List alone
```

**The nearest line wins.** A mode's own line goes before its layout's, and that before the card's. A
default applies only where none of them says anything. Here List shows 14 days, Day Cards and Grid 5.
[Column List](/features/column-list#what-it-takes-from-list) also takes List's lines, before Agenda's.

| Layout | `view`      | Its block   | Its modes, as `mode` and as blocks            |
| ------ | ----------- | ----------- | --------------------------------------------- |
| Agenda | `agenda`    | `agenda`    | `list`, `column_list`, `day_cards`, `summary` |
| Grid   | `time_grid` | `time_grid` | `day`, `days`                                 |
| Month  | `month`     | `month`     | `full_month`, `weeks`, `day_list`             |
| Year   | `year`      | `year`      | `planner`, `month_columns`, `dates`           |
| To-do  | `todos`     | `todos`     | none                                          |

An option written as `agenda → summary → lines` is `lines:` inside `summary:` inside `agenda:`. One without
an arrow goes at the top level. Where a table says **per layout**, its options may also go in a layout's
or a mode's block. The others are for the whole card, and inside a block they do nothing.

A font size may be any CSS font size, such as `14px`, `1.2em` or `120%`. An icon size is a length, never
a percentage. A size the card can't read counts as not written.

### For the Whole Card Alone

These hold for every layout, and do nothing in a layout's block.

What the card loads:

`profiles` · `entities` · `todo_lists` · `start_date` · `first_day_of_week` · `weather_entity` · `refresh_interval` · `refresh_on_navigate`

How it answers a press, its toolbar and full size:

`tap_action` · `hold_action` · `day_tap_action` · `event_tap_action` · `event_hold_action` · `open_links` · `allow_event_edit` · `allow_event_delete` · `hover_highlight` · `press_animation` · `minute_step` · `toolbar` · `overlay`

Its title, its colors, and how it writes dates:

`title` · `title_font_size` · `title_color` · `now_next` · `now_next_font_size` · `background_color` · `accent_color` · `weekday_color` · `day_color` · `month_color` · `weekend_weekday_color` · `weekend_day_color` · `weekend_month_color` · `today_weekday_color` · `today_day_color` · `today_month_color` · `time_24h` · `language` · `secondary_calendar`

Which kind of event it shows, and whether it hides when there is none:

`event_type` · `hide_when_empty`

**→ [Choose a Layout](/features/layouts)**

## 🚪 Opening & Switching

```yaml
view: agenda
views: [agenda, time_grid, month]
narrow:
  view: agenda
  mode: list
```

| Option                  | Type           | Default                    | Description                                                                                                                                                                                                                   |
| ----------------------- | -------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `config_version`        | number         | -                          | The format the card is written in. Current editor format: `8`. Write it on every card; see [below](#why-every-card-says-8)                                                                                                    |
| `card_id`               | string         | -                          | Written by the visual editor. It helps each device [recognize the card after an edit](/features/header-toolbar#what-each-device-remembers). You can leave it out                                                              |
| `view`                  | string         | `agenda`                   | The layout the card opens in: `agenda`, `time_grid`, `month`, `year`, or `todos` on a card with a [to-do list](/features/todos)                                                                                               |
| `views`                 | list           | all                        | The layouts the [layout switcher](/features/header-toolbar#switching-between-layouts) offers, by the names `view` takes. The one the card opens in is always offered. The card doesn't load what only a left-out layout needs |
| `narrow → view`         | string         | same as `view`             | The layout a [narrow card](/features/header-toolbar#starting-another-way-on-a-narrow-card) opens in: `agenda`, `time_grid`, `month`, `year` or `todos`. Without it, the next two do nothing                                   |
| `narrow → mode`         | string         | the layout's own           | The mode it opens in there, one of that layout's                                                                                                                                                                              |
| `narrow → below`        | number         | `600`                      | The card is narrow below this many pixels of its own width                                                                                                                                                                    |
| `idle_return`           | object         | -                          | Brings the card [back to its start](/features/header-toolbar#returning-to-the-start-by-itself) once nobody has touched it for a while. It needs both `minutes` and `devices`                                                  |
| `idle_return → minutes` | number         | -                          | Whole minutes without a touch, at least 1                                                                                                                                                                                     |
| `idle_return → to`      | string or list | `[view, today, calendars]` | What goes back: `view` (the layout, how it is drawn and the sidebar), `today` (the days the card opens with) and `calendars` (the filter)                                                                                     |
| `idle_return → devices` | string or list | -                          | `all`, or a list of Home Assistant's conditions, all of which the device has to meet                                                                                                                                          |
| `language`              | string         | `System`, fallback `en`    | The language of everything the card writes. It follows Home Assistant unless set; see [Language](/features/event-content#language)                                                                                            |

Which mode a layout opens in, and which ones viewers can pick, are `mode` and `modes` in the layout's own
block. Days and times are read in the time zone your Home Assistant profile sets; see
[Which Time Zone the Card Uses](/features/start-date-offset#which-time-zone-the-card-uses).

### Why Every Card Says 8

Before v8, some layouts kept a default of their own even where you wrote a value for the whole card. A
card without `config_version: 8` may be read that way, so that older cards stay as they were. On such a
card `event_font_size: 16px` reaches List but not Grid. With the line, it reaches both.

**→ [Header Toolbar](/features/header-toolbar)** and [Choose a Layout](/features/layouts)

## 🪪 Profiles

A [profile](/features/people) is a person, a place or anything else calendars and to-do lists belong to.
It has one chip in the filter, one lane, one color and one avatar.

```yaml
profiles:
  - name: Anna
    person: person.anna
    calendars:
      - calendar.anna
      - entity: calendar.work
        private: true
    todo_lists:
      - todo.anna
```

| Option                         | Type            | Default                                           | Description                                                                                                                                                                                                                                                                             |
| ------------------------------ | --------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`                     | list            | -                                                 | The card's profiles, in the order of their chips and lanes. The order also decides which copy of a duplicate event [`filter_duplicates`](/features/filtering#filtering-duplicate-events) keeps                                                                                          |
| `profiles → id`                | string          | from `name`, else its first calendar or list      | Lower-case letters, digits and `_`, starting with a letter. Never shown. Assigned to-dos and hidden chips name the profile by it, so keep it when you rename; see [Adding a Profile](/features/people#adding-a-profile)                                                                 |
| `profiles → name`              | string          | its person's, else its first calendar's or list's | The name on its chip and its lane                                                                                                                                                                                                                                                       |
| `profiles → person`            | string          | -                                                 | A `person.*` entity whose name and picture it takes. Changes nothing about who sees the card                                                                                                                                                                                            |
| `profiles → color`             | string          | Automatic                                         | The color of its chip, lane and avatar, and of every calendar and list under it that sets none: a CSS color, a [template](/features/title-templates#dynamic-calendar-colors), or `home-assistant`. [Name, Color & Avatar](/features/people#name-color-avatar) says what Automatic picks |
| `profiles → avatar`            | string          | its person's picture, else its initials           | A picture's address, an `mdi:` icon, an emoji, one or two letters, a `person.*` entity, `home-assistant` for its first calendar's icon, or `none`                                                                                                                                       |
| `profiles → avatar_size`       | string          | `1em`                                             | How tall the avatar before a title is. Entries on one line draw it at the line's size                                                                                                                                                                                                   |
| `profiles → lane`              | string or false | its own lane                                      | Another profile's `id`, or a name several profiles share, to share a [lane](/features/people#one-lane-per-profile). `others` has it start in the lane [Others](/features/lanes#a-lane-for-everybody-else), `false` gives it none                                                        |
| `profiles → visibility`        | list            | -                                                 | Home Assistant's conditions for [who sees it](/features/people#who-sees-a-profile): its calendars, lists, chip and lane                                                                                                                                                                 |
| `profiles → show_in_legend`    | boolean         | `true`                                            | Whether the calendar filter offers its chip                                                                                                                                                                                                                                             |
| `profiles → hidden_by_default` | boolean         | `false`                                           | Whether the filter starts with it hidden                                                                                                                                                                                                                                                |
| `profiles → calendars`         | list            | -                                                 | Its calendars, each an entity ID or an entry with the options below. A calendar may sit under several profiles, and twice under one                                                                                                                                                     |
| `profiles → todo_lists`        | list            | -                                                 | Its to-do lists, each a `todo.*` entity ID or an entry. A list sits under one profile                                                                                                                                                                                                   |

### A Profile's Calendars

Options for one calendar, inside its entry under `calendars`. Where the card has an option of the same
name, the calendar's wins.

| Option                               | Type           | Default                  | Description                                                                                                                                                                                                                         |
| ------------------------------------ | -------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `calendars → entity`                 | string         | -                        | The calendar's entity ID. Required in an entry                                                                                                                                                                                      |
| `calendars → name`                   | string         | Home Assistant's name    | Its [name on this card](/features/core-settings#naming-a-calendar-in-the-card): in the filter, the popover and for screen readers                                                                                                   |
| `calendars → color`                  | string         | the profile's `color`    | Its accent: the bar and tint of its events. A CSS color, a template, or `home-assistant`                                                                                                                                            |
| `calendars → event_color`            | string         | the card's `event_color` | The color of its events' titles; `accent` follows its own accent                                                                                                                                                                    |
| `calendars → label`                  | string or list | -                        | What stands before its events' titles: text, an emoji, an `mdi:` icon, a picture's address, a `person.*` entity, `home-assistant` for its icon there, or a [list of them](/features/core-settings#combining-a-picture-an-icon-text) |
| `calendars → label_type`             | string         | derived from `label`     | [How `label` is read](/features/core-settings#choosing-how-a-label-is-read): `none`, `text`, `icon`, `image`, or `tag` for a gray tag. Only needed where the card reads it wrong                                                    |
| `calendars → label_icon_color`       | string         | -                        | Color of an icon label; a CSS color or a template                                                                                                                                                                                   |
| `calendars → label_image_size`       | string         | `1em`                    | [Height of a picture label](/features/core-settings#sizing-a-picture-label)                                                                                                                                                         |
| `calendars → show_avatar`            | boolean        | `true`                   | Whether the profile's avatar leads its events' titles, [where the card draws one](/features/people#avatars-before-a-title)                                                                                                          |
| `calendars → text_scale`             | number         | `1`                      | [Size of its events' text](/features/core-settings#scaling-one-calendars-text), as a multiple of the card's: `0.75` is three quarters                                                                                               |
| `calendars → private`                | boolean        | `false`                  | Shows when its events are and [nothing they say](/features/core-settings#keeping-a-calendar-private)                                                                                                                                |
| `calendars → rules`                  | list           | -                        | [A label and a color by the words in a title](/features/filtering#labels-colors-by-words). The first rule that matches counts                                                                                                       |
| `rules → words`                      | string         | -                        | What the title has to contain, read as `allowlist` is. Required                                                                                                                                                                     |
| `rules → match`                      | string         | `anywhere`               | `anywhere`, `whole_words` or `start`                                                                                                                                                                                                |
| `rules → label`                      | string or list | the calendar's           | The label those events take, in the same forms as a calendar's `label`, `home-assistant` among them                                                                                                                                 |
| `rules → color`                      | string         | the calendar's           | The accent those events take; a CSS color, a template or `home-assistant`                                                                                                                                                           |
| `calendars → allowlist`              | string         | -                        | Keeps only events that match this pattern; see [Filtering](/features/filtering)                                                                                                                                                     |
| `calendars → blocklist`              | string         | -                        | Leaves out events that match this pattern                                                                                                                                                                                           |
| `calendars → filter_field`           | string         | `title`                  | What both read: `title`, `location` or `description`                                                                                                                                                                                |
| `calendars → filter_match`           | string         | `anywhere`               | How they match: `anywhere`, even inside a word, `whole_words`, or `start`                                                                                                                                                           |
| `calendars → event_type`             | string         | the card's `event_type`  | `all`, `timed` or `all_day`                                                                                                                                                                                                         |
| `calendars → starts_after`           | string         | -                        | Keeps timed events that start [at or after this time](/features/filtering#showing-events-that-start-at-certain-hours), as `HH:MM`. All-day events always show                                                                       |
| `calendars → starts_before`          | string         | -                        | Keeps timed events that start before this time. Earlier than `starts_after`, the hours run past midnight                                                                                                                            |
| `calendars → days_of_week`           | string         | -                        | `weekdays` or `weekends`, by the day a row lands on. The weekend follows the country set in Home Assistant, or its language                                                                                                         |
| `calendars → allday_expires_at`      | string         | midnight                 | When its all-day events [are over](/features/filtering#retiring-all-day-events-during-the-day), as `HH:MM` on their last day: gone where past events are hidden, else dimmed                                                        |
| `calendars → compact_events_to_show` | number         | -                        | Most events of this calendar while a List is [compact](/features/list-view#entity-level-vs-global-event-limits)                                                                                                                     |
| `calendars → replace_pattern`        | string         | -                        | A pattern to [replace in its events' text](/features/filtering#text-replacement). Unset, the whole field is replaced                                                                                                                |
| `calendars → replace_with`           | string         | -                        | What to put there. Unset, the match is removed                                                                                                                                                                                      |
| `calendars → replace_field`          | string         | `title`                  | Where: `title`, `location` or `description`                                                                                                                                                                                         |
| `calendars → year_pattern`           | string         | -                        | A pattern with a group around a four-digit year, to [read a birth year](/features/event-content#reading-birth-years-from-a-read-only-calendar) from a calendar you can't edit                                                       |
| `calendars → year_field`             | string         | `description`            | Where: `description` or `title`                                                                                                                                                                                                     |
| `calendars → day_tint`               | boolean        | `false`                  | In Month and Year, its all-day events [shade their days](/features/month-view#shading-the-days-of-a-school-break) instead of taking a line                                                                                          |
| `calendars → location_icon`          | string         | `mdi:map-marker-outline` | The icon beside its locations. Unset, a Microsoft Teams meeting gets the Teams icon                                                                                                                                                 |
| `calendars → show_weather`           | boolean        | `true`                   | `false` leaves the [forecast](/features/weather#turning-weather-off-for-one-calendar) out beside its events                                                                                                                         |

These do for one calendar what the card's option of the same name does: `show_time` · `show_location` ·
`show_description` · `show_countdown` · `countdown_max_days` · `show_countdown_allday` ·
`countdown_exact_days` · `show_time_left` · `split_multiday_events` · `multiday_banners`.

### A Profile's Lists

Options for one to-do list, inside its entry under `todo_lists`.

| Option                          | Type           | Default               | Description                                                                                                                                                          |
| ------------------------------- | -------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `todo_lists → entity`           | string         | -                     | The list's `todo.*` entity ID. Required in an entry                                                                                                                  |
| `todo_lists → name`             | string         | Home Assistant's name | Its name on this card                                                                                                                                                |
| `todo_lists → color`            | string         | the profile's color   | The color of its rings and heading, mixed toward the text color where it would be hard to see                                                                        |
| `todo_lists → label`            | string or list | -                     | What [stands for the list](/features/todos#putting-a-list-with-a-calendar) beside its to-dos, in the same forms as a calendar's `label`, `home-assistant` among them |
| `todo_lists → label_type`       | string         | derived from `label`  | How `label` is read: `none`, `text`, `icon`, `image` or `tag`                                                                                                        |
| `todo_lists → label_icon_color` | string         | -                     | Color of an icon label                                                                                                                                               |
| `todo_lists → show_avatar`      | boolean        | `true`                | Whether the profile's avatar leads its to-dos' titles                                                                                                                |
| `todo_lists → text_scale`       | number         | `1`                   | Size of its to-dos on calendar days, as a multiple of the card's                                                                                                     |
| `todo_lists → show_in_calendar` | boolean        | `true`                | Whether its dated to-dos stand on calendar days                                                                                                                      |
| `todo_lists → hide_when_empty`  | boolean        | `false`               | Whether it [leaves the card](/features/todos#hiding-an-empty-list) while it has no open to-do                                                                        |

**→ [Profiles](/features/people)**, [Calendars](/features/core-settings) and [Filtering & Text Replacement](/features/filtering)

## 🗂️ Days & Events

Which days the card shows and which events are on them.

```yaml
start_date: start_of_week
days_to_show: 7
show_past_events: true
time_grid:
  days_to_show: 3
```

**Per layout:** all but `start_date`, `event_type` and `hide_when_empty`.

| Option                   | Type              | Default              | Description                                                                                                                                                                                                                                                                                        |
| ------------------------ | ----------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `start_date`             | string            | Today                | The first day shown: a date (`2027-01-15`), `today`, `start_of_week`, a weekday's name, or `url` for the day in the page's address, with an offset such as `+7`, `-1w` or `+sat`. Month opens the month holding it; see [Dynamic Start Date](/features/start-date-offset#start-date-configuration) |
| `days_to_show`           | number            | `3`                  | Days shown, at least 1. The card loads the longest any layout asks for. Month and Year have [weeks](#month) and [months](#year) of their own, and a Column List [scrolls on](/features/column-list#a-fixed-number-of-days)                                                                         |
| `scroll`                 | string            | `auto`               | Whether the days [scroll on](/features/layout-appearance#scrolling-on) past `days_to_show` on a card with a height: `auto`, or `off` to stop there. May also go in a layout or a mode; the nearest wins                                                                                            |
| `show_empty_days`        | boolean           | `false`              | Show days without events, saying "No events". `true` in Day Cards and `true` in Grid. Month draws every day                                                                                                                                                                                        |
| `show_empty_today`       | boolean           | `false`              | Keep today when it is empty while other empty days are left out; see [Showing Today When It Is Empty](/features/event-content#showing-today-when-it-is-empty)                                                                                                                                      |
| `empty_day_text`         | string            | _translated default_ | Your own words for an empty day, in place of "No events"; see [Custom Empty Day Text](/features/event-content#custom-empty-day-text)                                                                                                                                                               |
| `hide_when_empty`        | boolean           | `false`              | [Hide the whole card](/features/event-content#hiding-the-card-when-empty) while the days it opens with hold no event. Ignored on a card with a to-do list                                                                                                                                          |
| `show_past_events`       | boolean           | `false`              | Show events that are over. `true` in Grid and `true` in Month. A page turned back always shows them                                                                                                                                                                                                |
| `event_type`             | string            | `all`                | The [events the card keeps](/features/filtering#separating-all-day-from-timed-events): `all`, `timed` or `all_day`                                                                                                                                                                                 |
| `filter_duplicates`      | boolean or string | `false`              | Show an event once when several calendars carry it: `true` where title, times and location match, `ignore_location` without the location, `merge_locations` the same and with every location listed; see [Filtering Duplicate Events](/features/filtering#filtering-duplicate-events)              |
| `duplicate_accent_color` | string            | -                    | Accent of an event kept from [two or more calendars](/features/filtering#labeling-coloring-shared-events). Unset, the first one's                                                                                                                                                                  |
| `split_multiday_events`  | boolean           | `false`              | Show a long event on [each day it covers](/features/multi-day-events), not only on its first. `true` in Day Cards. Agenda only                                                                                                                                                                     |
| `multiday_banners`       | boolean           | `true`               | In Grid and Month, draw a timed event of a full day or longer as [one banner](/features/grid-view#long-timed-events-as-banners) across its days                                                                                                                                                    |

**→ [Event Content & Display](/features/event-content)** and [Dynamic Start Date](/features/start-date-offset)

## 📰 Agenda

[Agenda](/features/agenda) reads the days in order. `list` stacks them, `column_list` runs
them on from column to column, `day_cards` sets them side by side, and `summary` gives each a line or two.

```yaml
agenda:
  mode: list
  compact_events_to_show: 6
  column_list:
    column_width: 320px
```

| Option                                            | Type    | Default                                                          | Description                                                                                                                                                                                   |
| ------------------------------------------------- | ------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agenda`                                          | object  | -                                                                | Agenda's own lines: the options below, and any marked per layout                                                                                                                              |
| `agenda → mode`                                   | string  | `list`                                                           | What Agenda opens in: `list`, `column_list`, `day_cards` or `summary`                                                                                                                         |
| `agenda → modes`                                  | list    | all                                                              | The modes viewers can pick with the [mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn). Where the list leaves `mode` out, Agenda opens in its first                       |
| `agenda → compact_days_to_show`                   | number  | -                                                                | List: most days shown while it is [compact](/features/list-view#compact-mode-event-limits)                                                                                                    |
| `agenda → compact_events_to_show`                 | number  | -                                                                | List: most events shown while it is compact, to-dos counted with them                                                                                                                         |
| `agenda → compact_events_complete_days`           | boolean | `false`                                                          | List: never cut a day off part-way while it is compact                                                                                                                                        |
| `agenda → compact_card_height`                    | string  | inherits `card_height`                                           | List: the card's height [while it is compact](/features/list-view#compact-expanded-heights). Set alone, it lets the card fold                                                                 |
| `agenda → compact_card_max_height`                | string  | inherits `card_max_height`                                       | List: the tallest it is while compact                                                                                                                                                         |
| `agenda → event_order`                            | string  | `earliest_first`                                                 | List and Summary: `latest_first` puts the [most recent day](/features/list-view#event-order) at the top                                                                                       |
| `agenda → skip_first_events`                      | number  | -                                                                | List and Summary: events left off the top, so a second card can [continue another](/features/list-view#continuing-a-list-on-a-second-card)                                                    |
| `agenda → date_vertical_alignment`                | string  | `middle`                                                         | List and Summary: how the date aligns with its events: `top`, `middle` or `bottom`                                                                                                            |
| `agenda → today_indicator_position`               | string  | `15% 50%`                                                        | List: where the [today indicator](/features/layout-appearance#placing-an-indicator) sits in the date column, as `x% y%` from the line's start. The tile ignores it                            |
| `agenda → month_separator_label`                  | boolean | `true`                                                           | List, Column List and Summary: [name each month](/features/layout-appearance#naming-the-month-on-its-rule) over its first day. `false` while `week_separator_label` is on                     |
| `agenda → month_separator_label_color`            | string  | `var(--secondary-text-color)`                                    | List, Column List and Summary: color of that name, and of a week's dates                                                                                                                      |
| `agenda → month_separator_label_font_size`        | string  | `12px`                                                           | List, Column List and Summary: size of that name, and of a week's dates                                                                                                                       |
| `agenda → week_separator_label`                   | boolean | `false`                                                          | [Each week's dates](/features/layout-appearance#week-dates) over its first day, such as "Jan 4 – 10". Brings a `week_separator_width` of `1px` in `var(--divider-color)` unless you set those |
| `agenda → weekend_background_color`               | string  | -                                                                | Round background [behind a weekend's dates](/features/layout-appearance#date-column-customization); none while unset                                                                          |
| `agenda → lanes_fallback`                         | string  | `scroll`                                                         | List: what happens when its [lanes](/features/lanes#how-narrow-a-lane-may-be) don't fit: `scroll` sideways, or `list` without lanes                                                           |
| `agenda → column_list → column_width`             | string  | `260px`                                                          | How [wide each column](/features/column-list#how-wide-a-column-is) of a Column List is: any CSS length from 160px but a percentage. Larger text makes them wider                              |
| `agenda → day_cards → arrange`                    | string  | `strip`                                                          | `two_rows` lets days without room take a [second row](/features/column-view#two-rows-of-days), on a card that grows with its events                                                           |
| `agenda → day_cards → min_day_width`              | number  | `140`                                                            | Narrowest a day may be, in pixels, before the card shows fewer                                                                                                                                |
| `agenda → day_cards → min_days_to_show`           | number  | `1`                                                              | Fewest days it may show. Without the toolbar's arrows, and under `cramp`, it is every day                                                                                                     |
| `agenda → day_cards → min_days_fallback`          | string  | `list`                                                           | What happens when even those don't fit: `list`, or `cramp`, which keeps the days and scrolls sideways                                                                                         |
| `agenda → day_cards → day_header_gap`             | string  | `8px`                                                            | Space under a day's date                                                                                                                                                                      |
| `agenda → day_cards → day_header_separator_width` | string  | `0px`                                                            | Thickness of a rule under the dates; `0px` draws none                                                                                                                                         |
| `agenda → day_cards → day_header_separator_color` | string  | `color-mix(in srgb, var(--primary-text-color) 18%, transparent)` | Color of that rule                                                                                                                                                                            |
| `agenda → summary → lines`                        | number  | `1`                                                              | Most lines a day takes in a [Summary](/features/summary-view): `1`, `2`, `3`, or `0` for as many as it needs                                                                                  |

**→ [List](/features/list-view)**, [Column List](/features/column-list), [Day Cards](/features/column-view) and [Summary](/features/summary-view)

## 🕒 Grid

[Grid](/features/grid-view) draws the days on an hour axis. Its block is `time_grid`. `day` shows one day,
`days` several side by side.

```yaml
time_grid:
  mode: days
  start_time: '08:00'
  end_time: '20:00'
  day:
    hour_height: 60px
```

| Option                                   | Type    | Default                                                          | Description                                                                                                                                                                      |
| ---------------------------------------- | ------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `time_grid`                              | object  | -                                                                | Grid's own lines: the options below, and any marked per layout                                                                                                                   |
| `time_grid → mode`                       | string  | `days`                                                           | What Grid opens in: `day` or `days`                                                                                                                                              |
| `time_grid → modes`                      | list    | all                                                              | The modes viewers can pick with the [mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn). Where the list leaves `mode` out, Grid opens in its first            |
| `time_grid → lanes_switch`               | boolean | `true`                                                           | Let viewers turn [lanes](/features/lanes) on and off in the mode button's menu, and [choose who has one](/features/header-toolbar#choosing-who-has-a-lane), in every layout      |
| `time_grid → lane_headers`               | string  | `auto`                                                           | `auto` names each lane under the date, by its avatar alone where the name has no room; `never` names none                                                                        |
| `time_grid → start_time`                 | string  | `07:00`                                                          | First hour shown, as `HH:mm`. A value the card can't read resets this and `end_time`                                                                                             |
| `time_grid → end_time`                   | string  | `22:00`                                                          | Last hour shown; `24:00` is the end of the day                                                                                                                                   |
| `time_grid → scroll`                     | string  | `auto`                                                           | On a wide card, whether the [rest of the day](/features/grid-view#choosing-the-hours-the-card-shows) is a scroll away: `auto`, or `off` for the hours above alone                |
| `time_grid → next_day_at`                | string  | `midnight`                                                       | When Grid [starts with the next day](/features/grid-view#going-on-to-the-next-day): `midnight`, `end_time`, or a time after `start_time`, as `'21:00'`                           |
| `time_grid → hour_height`                | string  | `48px`                                                           | Height of an hour. A card you gave a height [fits the hours to it](/features/grid-view#how-tall-an-hour-is), as does one without this line                                       |
| `time_grid → show_now_line`              | boolean | `true`                                                           | Show the [current time](/features/grid-view#the-now-line)                                                                                                                        |
| `time_grid → allday_band_max_rows`       | number  | `3`                                                              | Most rows of all-day events over the hours. Where a day has more, its last one is "+N more"                                                                                      |
| `time_grid → max_simultaneous_events`    | number  | `3`                                                              | Most events side by side before the rest go into a "+N" strip. A narrow day draws fewer                                                                                          |
| `time_grid → overlap_layout`             | string  | `cascade`                                                        | How [overlapping events](/features/grid-view#overlapping-events) are drawn: `cascade` lays a later one over the longer one it starts in; `columns` always sets them side by side |
| `time_grid → weekend_background_color`   | string  | `color-mix(in srgb, var(--primary-text-color) 4%, transparent)`  | Tint behind a weekend day; `transparent` for none                                                                                                                                |
| `time_grid → today_background_color`     | string  | `transparent`                                                    | Tint behind today, over the weekend's                                                                                                                                            |
| `time_grid → slot_minutes`               | number  | `60`                                                             | Minutes between the lines: `15`, `20`, `30` or `60`                                                                                                                              |
| `time_grid → hour_line_width`            | string  | `1px`                                                            | Thickness of those lines; `0px` removes them                                                                                                                                     |
| `time_grid → hour_line_color`            | string  | `color-mix(in srgb, var(--divider-color) 75%, transparent)`      | Their color                                                                                                                                                                      |
| `time_grid → show_axis_labels`           | boolean | `true`                                                           | Name the hours at the side                                                                                                                                                       |
| `time_grid → axis_label_minutes`         | number  | `60`                                                             | Minutes between those names: `30`, `60`, `120` or `180`                                                                                                                          |
| `time_grid → axis_width`                 | string  | `max-content`                                                    | Width of that column: `max-content` for the widest name, or a length in pixels                                                                                                   |
| `time_grid → allday_band_line_width`     | string  | `2px`                                                            | Thickness of the line under the all-day events                                                                                                                                   |
| `time_grid → allday_band_line_color`     | string  | `color-mix(in srgb, var(--divider-color) 75%, transparent)`      | Its color                                                                                                                                                                        |
| `time_grid → day_header_gap`             | string  | `8px`                                                            | Space under a day's date                                                                                                                                                         |
| `time_grid → day_header_separator_width` | string  | `1px`                                                            | Thickness of the rule under the dates; `0px` removes it                                                                                                                          |
| `time_grid → day_header_separator_color` | string  | `color-mix(in srgb, var(--primary-text-color) 18%, transparent)` | Its color                                                                                                                                                                        |
| `time_grid → days → min_day_width`       | number  | `100`                                                            | Narrowest a day may be, in pixels, before the card shows fewer. Three days fit at 383px, or 399px once the card showed a list                                                    |
| `time_grid → days → min_days_to_show`    | number  | `1`                                                              | Fewest days it may show                                                                                                                                                          |
| `time_grid → days → min_days_fallback`   | string  | `list`                                                           | What happens when even those don't fit: `list`, or `cramp`, which keeps the days and scrolls sideways                                                                            |

**→ [Grid](/features/grid-view)**

## 📅 Month

[Month](/features/month-view) draws whole weeks. `full_month` is six of them, `weeks` the coming ones, and
`day_list` a small month with a list of its days.

```yaml
view: month
month:
  mode: weeks
  weeks:
    count: 4
```

| Option                                      | Type   | Default                                                         | Description                                                                                                                                                            |
| ------------------------------------------- | ------ | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `month`                                     | object | -                                                               | Month's own lines: the options below, and any marked per layout                                                                                                        |
| `month → mode`                              | string | `full_month`                                                    | What Month opens in: `full_month`, `weeks` or `day_list`. A narrow card draws the small month in each                                                                  |
| `month → modes`                             | list   | all                                                             | The modes viewers can pick with the [mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn). Where the list leaves `mode` out, Month opens in its first |
| `month → weeks → count`                     | number | `4`                                                             | Weeks shown in `weeks`, `1` to `6`                                                                                                                                     |
| `month → day_list → narrow_card_height`     | string | inherits `card_height`                                          | `card_height` while the list is under the month. `auto` is Month's own                                                                                                 |
| `month → day_list → narrow_card_max_height` | string | inherits `card_max_height`                                      | The same for `card_max_height`. With the height `auto`, the card grows with the day's list up to it                                                                    |
| `month → min_day_width`                     | number | `80`                                                            | Narrowest a day may be, in pixels, before the month turns [narrow](/features/month-view#the-narrow-month)                                                              |
| `month → weekend_background_color`          | string | `color-mix(in srgb, var(--primary-text-color) 4%, transparent)` | Tint behind a weekend day; `transparent` for none                                                                                                                      |
| `month → today_background_color`            | string | `transparent`                                                   | Tint behind today, over the weekend's                                                                                                                                  |
| `month → cell_event_font_size`              | string | `12px`                                                          | Size of the titles in a wide month's days. Its lists take `event_font_size`                                                                                            |
| `month → cell_time_font_size`               | string | `10px`                                                          | Size of the times there. Its lists take `time_font_size`                                                                                                               |

[`scroll`](#days-events) says whether [the weeks](/features/month-view#scrolling-through-the-weeks) and [the list
beside the month](/features/month-view#the-list-beside-the-month) run on inside the card. It may go in `month`, or in
`weeks` or `day_list` for one of the two. How tall a month is without a height of its own is under
[How Tall the Month Is](/features/month-view#how-tall-the-month-is).

**→ [Month](/features/month-view)**

## 🗓️ Year

[Year](/features/year-view) draws twelve months. `planner` gives each a row, `month_columns` sets them side
by side, and `dates` lists what the year holds.

```yaml
view: year
year:
  mode: planner
  start_month: january
```

| Option                          | Type             | Default   | Description                                                                                                                                                                       |
| ------------------------------- | ---------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `year`                          | object           | -         | Year's own lines: the options below                                                                                                                                               |
| `year → mode`                   | string           | `planner` | What Year opens in: `planner`, `month_columns` or `dates`. A card under 594 px opens in `dates` in place of `planner`, unless [`narrow`](#opening-switching) or a viewer picks it |
| `year → modes`                  | list             | all       | The modes viewers can pick. Where the list leaves `mode` out, Year opens in its first. On a wide card `dates` is offered only where this list names it                            |
| `year → start_month`            | string or number | `current` | The month a year begins with: `current` for this one, `january`, or a month's number                                                                                              |
| `year → sources`                | list             | all       | The calendars and profiles a year shows, by entity or by profile `id`                                                                                                             |
| `year → max_rows`               | number           | `4`       | Most trips shown at the same time in a month, at least `2`; `0` for as many as it needs. Not in `dates`                                                                           |
| `year → planner → scroll`       | string           | `auto`    | Whether the Planner's months scroll inside the card: `auto`, or `off` for all twelve in its height, a year at a time. Days that don't fit the width scroll sideways either way    |
| `year → month_columns → months` | string or number | `auto`    | Months side by side: `auto` for as many as stay readable, or `1` to `12`, no more than fit                                                                                        |

`show_countdown` and `show_countdown_allday` may go in this block too, for the list of dates.

**→ [Year](/features/year-view)**

## ☑️ To-dos

What a card with [to-do lists](/features/todos) does with them. The lists themselves are
[under their profiles](#a-profiles-lists). A card without one ignores these.

```yaml
todos:
  sidebar: open
  sidebar_mode: today
```

| Option                                | Type              | Default                       | Description                                                                                                                                                                                   |
| ------------------------------------- | ----------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `day_line`                            | string or boolean | `auto`                        | Per layout. The [line](/features/todos#the-day-line) through a day's events and to-dos in List and Day Cards: `auto` while a list shows on days, `true` on any card with lists, `false` never |
| `todos`                               | object            | -                             | The options below                                                                                                                                                                             |
| `todos → sidebar`                     | string            | `auto`                        | How the [sidebar](/features/todos#the-sidebar) starts: `auto` open where it leaves the calendar enough room, never beside Year, `open` wherever it fits, `closed`                             |
| `todos → sidebar_mode`                | string            | `lists`                       | What it starts on: `lists`, or `today`                                                                                                                                                        |
| `todos → sidebar_list_switcher`       | boolean           | `false`                       | A row of avatars that shows [one list at a time](/features/todos#the-list-switcher)                                                                                                           |
| `todos → sidebar_min_rows`            | number            | `1`                           | Fewest rows each list keeps in the sidebar, `1` to `10`, before it scrolls                                                                                                                    |
| `todos → sidebar_width`               | number            | Automatic                     | The sidebar's [width](/features/todos#sidebar-width) in pixels, `180` to `440`. Automatic is 256 to 320                                                                                       |
| `todos → sidebar_density`             | string            | `default`                     | `default`, or `compact` for smaller text on tighter rows                                                                                                                                      |
| `todos → sidebar_list_name_font_size` | string            | from `sidebar_density`        | Size of a list's name in the sidebar                                                                                                                                                          |
| `todos → sidebar_list_name_color`     | string            | each list's own color         | Color of those names                                                                                                                                                                          |
| `todos → sidebar_todo_font_size`      | string            | from `sidebar_density`        | Size of a to-do's title in the sidebar                                                                                                                                                        |
| `todos → sidebar_todo_color`          | string            | `var(--primary-text-color)`   | Color of an open to-do's title there                                                                                                                                                          |
| `todos → sidebar_secondary_font_size` | string            | from `sidebar_density`        | Size of due dates, counts and "+N more" there                                                                                                                                                 |
| `todos → sidebar_secondary_color`     | string            | `var(--secondary-text-color)` | Their color. What is overdue keeps its own                                                                                                                                                    |
| `todos → sidebar_row_height`          | string            | from `sidebar_density`        | Height of a row there, at least 24px                                                                                                                                                          |
| `todos → default_sort`                | string            | `due_date`                    | [Order](/features/todos#sorting-a-list) on a list's own page: `due_date`, `alphabetical` or `custom`                                                                                          |
| `todos → show_completed`              | boolean           | `true`                        | Keep completed to-dos on their day, dimmed                                                                                                                                                    |
| `todos → show_notes`                  | boolean           | `true`                        | Show a to-do's notes under its title in the To-do view                                                                                                                                        |
| `todos → all_min_rows`                | number            | `5`                           | Fewest to-dos per list [under All](/features/todos#to-dos-per-list-in-all), `1` to `10`                                                                                                       |
| `todos → allow_edit`                  | boolean           | `true`                        | Whether a to-do can be changed. Checking off and adding stay. It only narrows what the list allows                                                                                            |
| `todos → allow_delete`                | boolean           | `true`                        | Whether a to-do can be deleted or moved to another list                                                                                                                                       |
| `todos → assignees`                   | boolean           | `true`                        | Whether to-dos can be [assigned](/features/todos#assignees-priority) to the card's profiles, from two on                                                                                      |
| `todos → priority`                    | boolean           | from `assignees`              | Whether to-dos take a priority. Unset, wherever the card assigns them                                                                                                                         |

The To-do view is offered as `todos` in [`views`](#opening-switching); to have it at full size alone, leave
it out there and name it in `overlay → views`.

**→ [To-dos](/features/todos)**

## 🏷️ Header & Toolbar

```yaml
title: Family
toolbar:
  show: true
  legend: chips
```

| Option                           | Type              | Default                           | Description                                                                                                                               |
| -------------------------------- | ----------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `title`                          | string            | -                                 | The card's title. It may be a [template](/features/title-templates)                                                                       |
| `title_font_size`                | string            | `--calendar-card-font-size-title` | Its size; with the toolbar, the size of the month beside it                                                                               |
| `title_color`                    | string            | `--calendar-card-color-title`     | Its color; with the toolbar, the color of the month                                                                                       |
| `now_next`                       | boolean           | `false`                           | Say above the days [what is on now and what comes next](/features/event-content#now-next). Agenda and Grid                                |
| `now_next_font_size`             | string            | 1.5 × `event_font_size`           | Size of those lines; smaller on a narrow card                                                                                             |
| `toolbar`                        | object            | -                                 | The [toolbar](/features/header-toolbar), with a line for each control                                                                     |
| `toolbar → show`                 | boolean           | `false`                           | Show it. The controls below come with it, but for `reset` and `overlay`                                                                   |
| `toolbar → navigation`           | boolean           | `true`                            | [Arrows, home button, date picker and swiping](/features/header-toolbar#paging-through-dates)                                             |
| `toolbar → view_switcher`        | boolean           | `true`                            | The [layout switcher](/features/header-toolbar#switching-between-layouts). `views` says what it offers                                    |
| `toolbar → mode_button`          | boolean or string | `auto`                            | The [mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn): `auto` with the layout switcher, `true` always, `false` never |
| `toolbar → legend`               | string or boolean | `menu`                            | The [calendar filter](/features/header-toolbar#showing-hiding-calendars), from two calendars or lists on: `menu`, `chips`, or `false`     |
| `toolbar → add_event`            | boolean           | `true`                            | The [add button](/features/actions#add-event-button), where a calendar takes new events                                                   |
| `toolbar → search`               | boolean           | `true`                            | [Search](/features/header-toolbar#searching-the-card). Needs `navigation`, but on a card of to-do lists alone                             |
| `toolbar → refresh`              | boolean           | `true`                            | A button that loads the events again                                                                                                      |
| `toolbar → todos`                | boolean           | `true`                            | The [sidebar](/features/todos#the-sidebar) button, on a card with to-do lists                                                             |
| `toolbar → reset`                | boolean           | `false`                           | A button that [undoes this device's choices](/features/header-toolbar#resetting-the-card)                                                 |
| `toolbar → overlay`              | boolean           | `false`                           | A button that opens the card [full size](/features/actions#opening-the-card-full-size)                                                    |
| `toolbar → size`                 | string            | `normal`                          | How large the arrows and chips are: `normal` or `large`                                                                                   |
| `toolbar → buttons`              | list              | `[]`                              | [Buttons of your own](/features/header-toolbar#your-own-buttons)                                                                          |
| `toolbar → buttons → icon`       | string            | -                                 | Its icon, such as `mdi:arrow-left`. Required                                                                                              |
| `toolbar → buttons → name`       | string            | -                                 | Its tooltip and name                                                                                                                      |
| `toolbar → buttons → tap_action` | object            | -                                 | What a press does: one of [the actions](#actions)                                                                                         |
| `toolbar → buttons → entity`     | string            | -                                 | What `toggle` and `more-info` act on. Unset, the first calendar shown                                                                     |

**→ [Header Toolbar](/features/header-toolbar)** and [Templates for Titles](/features/title-templates)

## 🖥️ Full Size

What the card is like when it is [opened over the whole dashboard](/features/actions#opening-the-card-full-size).
`overlay` takes any option of the card, the layouts' blocks included, over the card's own, but not its heights, `profiles`,
`todo_lists` or `todos`: to-dos are locked, and shown, as on the card.

```yaml
tap_action:
  action: overlay
overlay:
  view: month
  views: [agenda, month]
  month:
    mode: weeks
```

| Option                     | Type   | Default     | Description                                                                                                                                  |
| -------------------------- | ------ | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `overlay`                  | object | -           | Options for full size. Nearly everything it doesn't say is the card's own                                                                    |
| `overlay → view`           | string | `time_grid` | The layout it opens in: `agenda`, `time_grid`, `month` or `year`                                                                             |
| `overlay → views`          | list   | all         | The layouts its switcher offers, `todos` among them                                                                                          |
| `overlay → days_to_show`   | number | `7`         | Days shown in Agenda and Grid, whatever the card shows                                                                                       |
| `overlay → day_tap_action` | object | `open-day`  | What [a tap on a day](/features/actions#opening-a-day) does there. Unwritten, the card's own `day_tap_action` counts where it does something |
| `overlay → size`           | string | `panel`     | `panel`, over the dimmed dashboard, or `screen`, edge to edge. A phone always takes the whole screen                                         |

**→ [Opening the Card Full Size](/features/actions#opening-the-card-full-size)**

## 📏 Heights, Spacing & Colors

**Per layout:** all but `background_color` and `accent_color`.

```yaml
card_height: 600px
agenda:
  card_height: auto
  event_gap: 6px
```

| Option                    | Type    | Default                                                     | Description                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------- | ------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `card_height`             | string  | 12 rows                                                     | The [whole card's height](/features/layout-appearance#card-dimensions-scrolling), title and toolbar included. Unset, it is [what the tallest layout offered needs, or on a phone as tall as its days](/features/layout-appearance#without-a-height). `auto` is its content's, or Month's own. A length such as `600px` or `calc(100dvh - 56px)`, never a percentage. Rows set in a Sections dashboard go before it |
| `card_max_height`         | string  | `none`                                                      | The tallest the card may grow. A wide Month keeps its own height under it                                                                                                                                                                                                                                                                                                                                          |
| `height`                  | string  | `auto`                                                      | Height of [the events under the header](/features/layout-appearance#the-events-area). A length in `card_height` takes its place. Not in Month                                                                                                                                                                                                                                                                      |
| `max_height`              | string  | `none`                                                      | The tallest those events may grow. Not in Month                                                                                                                                                                                                                                                                                                                                                                    |
| `additional_card_spacing` | string  | `0px`                                                       | Extra space at the card's top and bottom                                                                                                                                                                                                                                                                                                                                                                           |
| `day_spacing`             | string  | `10px`                                                      | Space between days. `1px` in Grid                                                                                                                                                                                                                                                                                                                                                                                  |
| `event_gap`               | string  | `0px`                                                       | [Space between the events](/features/layout-appearance#gaps-between-events) of a day; `0px` keeps them in one block. `6px` in Month                                                                                                                                                                                                                                                                                |
| `event_spacing`           | string  | `4px`                                                       | Space above and below the text of an event                                                                                                                                                                                                                                                                                                                                                                         |
| `vertical_line_width`     | string  | `2px`                                                       | Width of the bar beside each event; `0px` hides it. `3px` in Month                                                                                                                                                                                                                                                                                                                                                 |
| `background_color`        | string  | `--ha-card-background`                                      | The card's background                                                                                                                                                                                                                                                                                                                                                                                              |
| `accent_color`            | string  | `var(--primary-color, #03a9f4)`                             | Accent of calendars that have none of their own; `home-assistant` follows [each calendar's color there](/features/core-settings#using-the-colors-from-home-assistant)                                                                                                                                                                                                                                              |
| `lanes`                   | boolean | `false`                                                     | Give each profile a [lane](/features/lanes): a column in List, a row in Day Cards, a slice of each day in Grid                                                                                                                                                                                                                                                                                                     |
| `min_lane_width`          | number  | `112`                                                       | Narrowest a lane may be in List, in pixels. `56` in Grid, 64 where it shows one day                                                                                                                                                                                                                                                                                                                                |
| `lane_separator_width`    | string  | `1px`                                                       | Width of the [line between lanes](/features/lanes#lines-between-lanes) in List and Day Cards; `0px` removes it                                                                                                                                                                                                                                                                                                     |
| `lane_separator_color`    | string  | `color-mix(in srgb, var(--divider-color) 75%, transparent)` | Its color                                                                                                                                                                                                                                                                                                                                                                                                          |

**→ [Layout & Appearance](/features/layout-appearance)** and [Calendar Lanes](/features/lanes)

## 🔢 Week Numbers & Separators

**Per layout:** all but `first_day_of_week`.

```yaml
show_week_numbers: iso
day_separator_width: 1px
```

| Option                         | Type    | Default                                              | Description                                                                                                     |
| ------------------------------ | ------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `first_day_of_week`            | string  | `system`                                             | `monday`, `sunday`, or `system` to follow Home Assistant                                                        |
| `show_week_numbers`            | string  | `null`                                               | [Week numbers](/features/layout-appearance#week-numbers-visual-separators): `iso`, `simple`, or `null` for none |
| `show_current_week_number`     | boolean | `true`                                               | Show the number of the first week in view                                                                       |
| `week_number_font_size`        | string  | `12px`                                               | Their size in the days. `13.5px` in Month. In an opened day's heading the number is always `12px`               |
| `week_number_color`            | string  | inherits the tile's shade of `today_indicator_color` | Their color                                                                                                     |
| `week_number_background_color` | string  | inherits the date tile's wash                        | Their background. Month draws none                                                                              |
| `day_separator_width`          | string  | unset                                                | Width of the line between days. `1px` in Grid; elsewhere none, but a quiet one where lanes are drawn            |
| `day_separator_color`          | string  | `var(--secondary-text-color)`                        | Its color. Lighter in Grid                                                                                      |
| `week_separator_width`         | string  | `0px`                                                | Width of the line between weeks. `1px` in Agenda while `week_separator_label` is on                             |
| `week_separator_color`         | string  | inherits `week_number_background_color`              | Its color. `var(--divider-color)` in Agenda while `week_separator_label` is on                                  |
| `month_separator_width`        | string  | `0px`                                                | Width of the line between months. `1px` beside a month's name in Agenda's lists while unset                     |
| `month_separator_color`        | string  | `var(--primary-text-color)`                          | Its color. `var(--divider-color)` in Agenda's lists while unset                                                 |

**→ [Week Numbers & Visual Separators](/features/layout-appearance#week-numbers-visual-separators)**

## 📆 Dates

How a day's date and today's look.

**Per layout:** the sizes, scales, weights and `show_month`, and the indicator. The colors are the whole
card's, `today_indicator_color` aside.

```yaml
today_indicator: tile
day_font_size: 30px
weekend_day_color: var(--error-color)
```

| Option                   | Type              | Default                                                | Description                                                                                                                                                                                                     |
| ------------------------ | ----------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `today_indicator`        | boolean or string | `tile`                                                 | What [marks today](/features/layout-appearance#today-indicator): `tile`, `dot` or `true`, `pulse`, `glow`, an `mdi:` icon, an emoji, a picture's address, any text, or `false`. Month draws the tile or nothing |
| `today_indicator_color`  | string            | `var(--primary-color, #03a9f4)`                        | Its color, which week numbers follow                                                                                                                                                                            |
| `today_indicator_size`   | string            | `6px`                                                  | Its size. The tile takes its own from `day_font_size`                                                                                                                                                           |
| `weekday_font_size`      | string            | `14px`                                                 | Size of the weekday. `16px` in Month                                                                                                                                                                            |
| `weekday_color`          | string            | `--primary-text-color`                                 | Its color                                                                                                                                                                                                       |
| `day_font_size`          | string            | `26px`                                                 | Size of the day's number. `16px` in Month and `20px` in Summary                                                                                                                                                 |
| `day_color`              | string            | `--primary-text-color`                                 | Its color                                                                                                                                                                                                       |
| `show_month`             | boolean           | `true`                                                 | Show the month's name in the date. `false` in Summary, whose [months begin under a line](/features/summary-view#where-a-month-begins). In Month, on a wide month's 1st                                          |
| `month_font_size`        | string            | `12px`                                                 | Its size. `16px` in Month                                                                                                                                                                                       |
| `month_color`            | string            | `--primary-text-color`                                 | Its color                                                                                                                                                                                                       |
| `secondary_calendar`     | string            | -                                                      | Each date [in a second calendar](/features/layout-appearance#a-second-calendar) too: `hebrew`, `islamic-umalqura`, `islamic-civil`, `persian`, `chinese` or `dangi`                                             |
| `weekend_weekday_color`  | string            | inherits `weekday_color`                               | The weekday on a weekend                                                                                                                                                                                        |
| `weekend_day_color`      | string            | inherits `day_color`                                   | The number on a weekend                                                                                                                                                                                         |
| `weekend_month_color`    | string            | inherits `month_color`                                 | The month on a weekend                                                                                                                                                                                          |
| `today_weekday_color`    | string            | inherits `weekend_weekday_color`, then `weekday_color` | The weekday on today                                                                                                                                                                                            |
| `today_day_color`        | string            | inherits `weekend_day_color`, then `day_color`         | The number on today; on the tile a shade of its color, unless set                                                                                                                                               |
| `today_month_color`      | string            | inherits `weekend_month_color`, then `month_color`     | The month on today                                                                                                                                                                                              |
| `today_date_scale`       | number            | `1`                                                    | [Today's date](/features/layout-appearance#today-past-days) at this multiple of its size                                                                                                                        |
| `today_date_font_weight` | string or number  | `default`                                              | Its weight: `light`, `regular`, `medium`, `bold`, a number from 1 to 1000, or `default`                                                                                                                         |
| `past_date_scale`        | number            | `1`                                                    | The dates of past days at this multiple                                                                                                                                                                         |
| `past_date_font_weight`  | string or number  | `default`                                              | Their weight                                                                                                                                                                                                    |
| `past_date_opacity`      | number            | `100`                                                  | Their opacity, 0 to 100                                                                                                                                                                                         |

**→ [Date Column](/features/layout-appearance#date-column-customization)** and [Today Indicator](/features/layout-appearance#today-indicator)

## 📝 Events

What an event shows, and how it looks.

**Per layout:** every one. Grid starts several of them from
[a value of its own](/features/grid-view#options-that-start-from-a-different-default).

```yaml
show_location: false
show_countdown: true
event_font_size: 15px
time_grid:
  event_font_size: 13px
```

| Option                          | Type    | Default                | Description                                                                                                                                               |
| ------------------------------- | ------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `event_font_size`               | string  | `14px`                 | Size of a title and its label. `12px` in Grid                                                                                                             |
| `event_color`                   | string  | `--primary-text-color` | Color of a title; `accent` for a readable shade of its calendar's. `accent` in Grid                                                                       |
| `event_background_opacity`      | number  | `0`                    | How strongly an event is tinted in its calendar's color, 0 to 100. `20` in Grid                                                                           |
| `past_event_opacity`            | number  | `60`                   | Opacity of an event that is over, 0 to 100; see [Past Events](/features/event-content#past-events-display)                                                |
| `title_max_lines`               | number  | `0`                    | Most lines of a title; `0` for no limit                                                                                                                   |
| `scroll_long_titles`            | boolean | `false`                | Keep a long title on one line and [scroll it](/features/event-content#scrolling-long-titles)                                                              |
| `show_labels`                   | boolean | `true`                 | Show [calendar labels](/features/event-content#hiding-calendar-labels) before titles                                                                      |
| `show_now_indicator`            | boolean | `true`                 | Mark an event under way that is shorter than a full day, with "Now ·" before its time; see [The Now Indicator](/features/event-content#the-now-indicator) |
| `now_color`                     | string  | `#34d399`              | The color of now, for that mark and Grid's line                                                                                                           |
| `empty_day_color`               | string  | `--primary-text-color` | Color of "No events", at 60%                                                                                                                              |
| `event_icon_vertical_alignment` | string  | `top`                  | How the icons align with their text: `top`, `middle` or `bottom`                                                                                          |

### Time

What the line under a title says about when an event is.

| Option                      | Type              | Default                  | Description                                                                                                                  |
| --------------------------- | ----------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `show_time`                 | boolean           | `true`                   | Show times                                                                                                                   |
| `time_position`             | string            | `below`                  | `below` the title, or `title`, [at the end of its line](/features/event-content#time-beside-the-title). Agenda only          |
| `time_24h`                  | boolean or string | `System`                 | `true` for 24 hours, `false` for 12, `system` to follow Home Assistant. For the whole card                                   |
| `time_two_digit_hours`      | boolean           | `false`                  | Write hours with two digits                                                                                                  |
| `show_end_time`             | boolean           | `true`                   | Show when an event ends                                                                                                      |
| `show_duration`             | boolean           | `false`                  | Show [how long it lasts](/features/event-content#event-duration)                                                             |
| `show_single_allday_time`   | boolean           | `true`                   | Show "All day" on an all-day event of one day                                                                                |
| `show_multiday_allday_time` | boolean           | `true`                   | Show the time row on an all-day event of several days, which says when it ends or which day it is                            |
| `time_font_size`            | string            | `12px`                   | Its size                                                                                                                     |
| `time_color`                | string            | `--secondary-text-color` | Its color; `accent` as for titles. `accent` in Grid                                                                          |
| `time_icon_size`            | string            | `14px`                   | Size of the clock                                                                                                            |
| `time_max_lines`            | number            | `0`                      | Most lines; `0` for no limit                                                                                                 |
| `allday_badge`              | string            | `off`                    | A [pill for all-day events](/features/event-content#the-all-day-badge): `off`, around the `title`, or in place of the `time` |
| `allday_badge_style`        | string            | `subtle`                 | Its look: `subtle`, `outline`, `tinted` or `filled`                                                                          |
| `allday_badge_color`        | string            | `accent`                 | Its color: `accent`, `text` for the row's own, or a CSS color                                                                |

### Countdown & Progress

What an event says about how far off or how far along it is.

| Option                  | Type              | Default                       | Description                                                                                                                                      |
| ----------------------- | ----------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `show_countdown`        | boolean or string | `false`                       | Show [how long until an event](/features/event-content#countdown-display), or since; `once_per_day` leaves out one that repeats the one above it |
| `countdown_max_days`    | number            | -                             | Only for events within this many days, either way                                                                                                |
| `show_countdown_allday` | boolean           | `true`                        | For all-day events too                                                                                                                           |
| `countdown_exact_days`  | boolean           | `false`                       | Count in days, never in months or years                                                                                                          |
| `show_time_left`        | boolean           | `false`                       | Show [how long a running event has left](/features/event-content#time-left-on-a-running-event)                                                   |
| `show_progress_bar`     | boolean           | `false`                       | Show a [bar on a running event](/features/event-content#progress-bar-display)                                                                    |
| `progress_bar_color`    | string            | `var(--secondary-text-color)` | Its color; `accent` as for titles. `accent` in Grid                                                                                              |
| `progress_bar_height`   | string            | `0.75em`                      | Its height; an `em` is the time's size                                                                                                           |
| `progress_bar_width`    | string            | _per placement_               | Its width. Unset, `60px` in List, 80% on a row of its own, `100%` in Grid                                                                        |

### Location & Description

Whether an event shows them, and how much of them.

| Option                    | Type              | Default                  | Description                                                               |
| ------------------------- | ----------------- | ------------------------ | ------------------------------------------------------------------------- |
| `show_location`           | boolean           | `true`                   | Show where an event is. `false` in Grid                                   |
| `show_location_allday`    | boolean           | `true`                   | On all-day events too                                                     |
| `remove_location_country` | boolean or string | `false`                  | Leave the country out of it: `true`, or a pattern such as `"USA\|Canada"` |
| `location_font_size`      | string            | `12px`                   | Its size                                                                  |
| `location_color`          | string            | `--secondary-text-color` | Its color; `accent` as for titles. `accent` in Grid                       |
| `location_icon_size`      | string            | `14px`                   | Size of its icon                                                          |
| `location_max_lines`      | number            | `0`                      | Most lines; `0` for no limit                                              |
| `show_description`        | boolean           | `false`                  | Show an event's description                                               |
| `show_description_allday` | boolean           | `true`                   | On all-day events too                                                     |
| `description_font_size`   | string            | `12px`                   | Its size                                                                  |
| `description_color`       | string            | `--secondary-text-color` | Its color; `accent` as for titles. `accent` in Grid                       |
| `description_icon_size`   | string            | `14px`                   | Size of its icon                                                          |
| `description_max_lines`   | number            | `0`                      | Most lines; `0` for no limit                                              |

**→ [Event Content & Display](/features/event-content)**

## 🌦️ Weather

`weather_entity` names the forecast. A layout shows it where its block, or a mode's, has a `weather` of its
own; there is no line for the whole card.

```yaml
weather_entity: weather.home
agenda:
  weather:
    position: date
    date:
      show_low_temp: true
```

| Option               | Type   | Default | Description                                                                                                                          |
| -------------------- | ------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `weather_entity`     | string | -       | The Home Assistant weather entity                                                                                                    |
| `weather`            | object | -       | In a layout's or a mode's block: how it shows the forecast                                                                           |
| `weather → position` | string | `none`  | `none`, `date` beside the date, `event` beside the events, or `both`. Month shows it beside events alone; Summary and Year show none |
| `weather → date`     | object | -       | The forecast beside the date                                                                                                         |
| `weather → event`    | object | -       | The forecast beside events                                                                                                           |

What each of the two takes:

| Scope             | Accepted options                                                                                                                                                      |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `weather → date`  | `show_conditions` · `show_high_temp` · `show_low_temp` · `show_uv_index` · `uv_index_threshold` · `icon_size` · `font_size` · `color`                                 |
| `weather → event` | `show_conditions` · `show_temp` · `show_uv_index` · `uv_index_threshold` · `daily_forecast_fallback` · `own_line` · `max_lines` · `icon_size` · `font_size` · `color` |

**→ [Weather Integration](/features/weather)**, with their types and defaults

## 👆 Actions

```yaml
tap_action:
  action: overlay
day_tap_action:
  action: add-event
```

| Option               | Type    | Default    | Description                                                                                                                                                                                          |
| -------------------- | ------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tap_action`         | object  | `none`     | What [a tap on the card](/features/actions#custom-tap-hold-actions) does: one of Home Assistant's actions, or the card's own `expand`, `refresh`, `add-event`, `reset`, `overlay` or `back`          |
| `hold_action`        | object  | `none`     | What a hold does                                                                                                                                                                                     |
| `day_tap_action`     | object  | `open-day` | What [a tap on a day](/features/actions#opening-a-day) does: `open-day`, `day-panel`, `add-event`, one of Home Assistant's, or `none`. Unwritten, it gives way to a `tap_action` that does something |
| `event_tap_action`   | object  | `details`  | What [a tap on an event](/features/actions#tapping-an-event) does: `details`, one of Home Assistant's actions, or `none` to leave it to `tap_action`                                                 |
| `event_hold_action`  | object  | `none`     | What a hold on an event does; `none` leaves it to `hold_action`                                                                                                                                      |
| `allow_event_edit`   | boolean | `true`     | Whether an event can be [changed or dragged](/features/actions#editing-deleting-events). It only narrows what the calendar allows                                                                    |
| `allow_event_delete` | boolean | `true`     | Whether an event can be deleted or moved to another calendar                                                                                                                                         |
| `open_links`         | boolean | `false`    | Make [web addresses in an event's row](/features/actions#links-in-events) links. Only where a tap and a hold on an event do nothing of their own                                                     |
| `minute_step`        | number  | `5`        | Minutes between the times the [time picker](/features/actions#minute-steps) offers: `1`, `5`, `10`, `15` or `30`                                                                                     |
| `hover_highlight`    | boolean | `true`     | Shade what the [mouse](/features/actions#hover-press-feedback) is over                                                                                                                               |
| `press_animation`    | boolean | `true`     | Shade what is pressed                                                                                                                                                                                |

### Action Parameters

An action is an object whose `action` says what to do. The other keys are Home Assistant's:

`action` · `entity` · `navigation_path` · `navigation_replace` · `url_path` · `perform_action` · `data` ·
`target` · `confirmation`

`service`, `service_data` and `open_tab` still read, from older cards. On an event or a day, a field in
braces such as `{title}` or `{date}` is filled in; see
[Using the Event's Fields](/features/actions#using-the-events-fields-in-an-action) and
[Running Another Action From a Day](/features/actions#running-another-action-from-a-day). `back` takes a
`navigation_path`, for when there is no page to go back to.

**→ [Actions & Interactions](/features/actions)**

## ⚡ Refresh

When the card loads its events again.

| Option                | Type    | Default | Description                                                                                                                                                       |
| --------------------- | ------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `refresh_interval`    | number  | `30`    | Minutes between loads where Home Assistant doesn't [send changes by itself](/features/performance#loading-refreshing), before 2026.5 or for a calendar that fails |
| `refresh_on_navigate` | boolean | `true`  | Load the events again when the card appears, once those it remembers are 5 seconds old                                                                            |

**→ [Performance & Caching](/features/performance)**

## 💤 What Each Layout Leaves Out

These do nothing in the layout named, and still apply in the others. The editor doesn't show them on that
layout's pages.

### In Column List

`date_vertical_alignment` · `lanes` · `lane_separator_width` · `lane_separator_color` · `min_lane_width` · `lanes_fallback`

Its dates stand at the top of their day, and its columns are days, not people.

### In Day Cards

`multiday_banners` · `compact_days_to_show` · `compact_events_to_show` · `compact_events_complete_days` · `compact_card_height` · `compact_card_max_height` · `event_order` · `skip_first_events` · `scroll` · `date_vertical_alignment` · `today_indicator_position` · `month_separator_label` · `month_separator_label_color` · `month_separator_label_font_size` · `lanes_fallback` · `min_lane_width`

### In Summary

`multiday_banners` · `compact_days_to_show` · `compact_events_to_show` · `compact_events_complete_days` · `compact_card_height` · `compact_card_max_height` · `today_indicator_position` · `lanes_fallback` · `day_line` · `lanes` · `min_lane_width` · `lane_separator_width` · `lane_separator_color` · `title_max_lines` · `scroll_long_titles` · `event_icon_vertical_alignment` · `time_position` · `show_end_time` · `show_duration` · `show_single_allday_time` · `time_icon_size` · `time_max_lines` · `allday_badge` · `show_countdown` · `countdown_max_days` · `show_countdown_allday` · `countdown_exact_days` · `show_time_left` · `show_progress_bar` · `progress_bar_color` · `progress_bar_height` · `progress_bar_width` · `show_location` · `show_location_allday` · `remove_location_country` · `location_font_size` · `location_color` · `location_icon_size` · `location_max_lines` · `show_description` · `show_description_allday` · `description_font_size` · `description_color` · `description_icon_size` · `description_max_lines`

A day there is a line or two of short titles, so nothing else of an event has room.

### In Grid

`empty_day_text` · `split_multiday_events` · `compact_days_to_show` · `compact_events_to_show` · `compact_events_complete_days` · `compact_card_height` · `compact_card_max_height` · `event_order` · `skip_first_events` · `date_vertical_alignment` · `today_indicator_position` · `month_separator_label` · `month_separator_label_color` · `month_separator_label_font_size` · `lanes_fallback` · `day_line` · `event_gap` · `event_spacing` · `lane_separator_width` · `lane_separator_color` · `show_now_indicator` · `empty_day_color` · `time_position` · `show_single_allday_time` · `show_multiday_allday_time` · `time_max_lines` · `allday_badge` · `allday_badge_style` · `allday_badge_color` · `show_countdown_allday` · `show_location_allday` · `show_description_allday`

### In Month

`days_to_show` · `show_empty_days` · `show_empty_today` · `empty_day_text` · `split_multiday_events` · `compact_days_to_show` · `compact_events_to_show` · `compact_events_complete_days` · `compact_card_height` · `compact_card_max_height` · `event_order` · `skip_first_events` · `date_vertical_alignment` · `today_indicator_position` · `month_separator_label` · `month_separator_label_color` · `month_separator_label_font_size` · `lanes_fallback` · `day_line` · `height` · `max_height` · `day_spacing` · `lanes` · `min_lane_width` · `lane_separator_width` · `lane_separator_color` · `week_number_background_color` · `day_separator_width` · `day_separator_color` · `week_separator_width` · `week_separator_color` · `month_separator_width` · `month_separator_color` · `today_indicator_size` · `today_date_scale` · `past_date_scale` · `title_max_lines` · `empty_day_color` · `event_icon_vertical_alignment` · `time_position` · `show_multiday_allday_time` · `time_icon_size` · `time_max_lines` · `allday_badge` · `allday_badge_style` · `allday_badge_color` · `show_countdown` · `countdown_max_days` · `show_countdown_allday` · `countdown_exact_days` · `show_time_left` · `show_progress_bar` · `progress_bar_color` · `progress_bar_height` · `progress_bar_width` · `location_max_lines` · `show_description` · `show_description_allday` · `description_font_size` · `description_color` · `description_icon_size` · `description_max_lines`

Year reads only what is in [its table](#year), and the colors and first weekday of the card.

**→ [Choose a Layout](/features/layouts)**

## 🕰️ Older Lines

From before v8. The card still reads each, and the visual editor writes the new one the first time you save.
[Where Each Old Line Went](/guide/upgrading#where-each-old-line-went) has the rest.

| Option                            | Type   | Default | Description                                                                                                   |
| --------------------------------- | ------ | ------- | ------------------------------------------------------------------------------------------------------------- |
| `list`                            | object | -       | Now `agenda → list`                                                                                           |
| `column`                          | object | -       | Now `agenda → day_cards`                                                                                      |
| `entities`                        | list   | -       | The card's calendars. Now under `profiles`; see [Older Configurations](/features/people#older-configurations) |
| `todo_lists`                      | list   | -       | The card's to-do lists. Now under `profiles`                                                                  |
| `identities`                      | list   | -       | People and spaces of v7.2's test versions, and `belongs_to` under them. Now `profiles`                        |
| `month → start`                   | string | `month` | `week` is now `month → mode: weeks`                                                                           |
| `toolbar → view_switcher_layouts` | list   | all     | Now `views`                                                                                                   |
| `todos → view_in`                 | string | `card`  | `full_size` is now `views` without `todos`, and `overlay → views` with it                                     |

**→ [Upgrading & Going Back](/guide/upgrading)** and [Older Configurations](/features/people#older-configurations)
