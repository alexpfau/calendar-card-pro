# Upgrading & Going Back

v8 keeps every card you have working. Some things look or behave differently after an update, and this page lists them, newest
first: v8, then v7.2's profiles, then v7, then v6. It also says what the visual editor changes when it first opens an older card,
and how to go back to the previous version if you need to.

## 📐 Upgrading From v7 to v8

Just upgraded? Your card opens in the same layout as before, with the same calendars and options, and your YAML goes
on working as it stands. What looks or behaves differently is below, with the line that brings the old
way back where there is one.

### Copy Your YAML First

Installing v8, or opening the editor without saving, leaves your YAML as it is. **Back it up before
converting a card,** whether you save it in the visual editor or rewrite it by hand. v7.2 refuses
`config_version: 8` and says "This card was saved with a newer version of Calendar Card Pro."
An older v7 release may not show that warning, but it doesn't understand the new options.

1. Open the dashboard, then **Edit dashboard → ⋮ → Raw configuration editor**.
2. Copy everything into a file.
3. To go back after either kind of conversion, install v7 again and restore the original YAML in the same editor.

### The Old Way Back, in One Block

The usual lines that undo a change, together; more are in the sections below. Take the ones you want and add them to your card, whether it
is written in v7's lines or v8's. Merge them into blocks it already has, such as `toolbar:`. A value
your card has for one way to draw a layout, such as one under `month → weeks`, wins over a line here. In the
visual editor each has a setting too.

::: warning A Card of Profiles Without a Version
If your card lists `profiles` and has no `config_version`, write `config_version: 7` before you add a
line from this page. Otherwise that line makes it a v8 card, and a size or color you set for the whole
card then reaches layouts that kept their own.
:::

```yaml
show_multiday_allday_time: false # no "Day 2 of 3" on all-day events
agenda:
  month_separator_label: false # no month's name over its first day in a list
day_tap_action:
  action: none # a tap on a day does what a tap on the card does: nothing, or your tap_action
views: [agenda, time_grid, month] # the ones yours offered, without year; todos too if it had them
toolbar:
  mode_button: false # no "List" or "5 Days" button beside the arrows, and no menu with it
time_grid:
  lane_headers: never # no names over Grid's lanes
  lanes_switch: false # lanes stay as you set them, in every layout; viewers can't change them
  days:
    min_days_to_show: 2 # with several days, a list again where two of them have no room
scroll: 'off' # a list with a height ends at days_to_show, a month's weeks and days turn page by page, and Grid shows its hours alone
overlay:
  day_tap_action:
    action: add-event # at full size, a tap beside a date adds an event; the date opens the day
```

**What no line brings back:** the names in the layout switcher, where List and Columns are one entry, Agenda, and the larger
tile on today in a wide month. The sections below say what else is new.

### The Toolbar

The toolbar names the layouts anew, and has one button more. A card without a toolbar stays as it is.

- **Agenda, Grid, Month and Year** are what the [layout switcher](/features/header-toolbar#switching-between-layouts)
  offers. List and Columns are both Agenda now, and Columns are called **Day Cards**. The card opens in
  the one it opened in before.
- **A button beside the arrows** says how the layout is drawn, such as "List" or "5 Days". It holds the
  [ways to draw it](/features/header-toolbar#choosing-how-a-layout-is-drawn), the number of days or weeks,
  and [lanes](/features/lanes): on or off, and [who has one](/features/header-toolbar#choosing-who-has-a-lane). `toolbar → mode_button: false` removes it.
- **[Summary](/features/summary-view)** is new, Agenda's third mode, with a line or a few for each day. On a card with a set
  height it [scrolls on](/features/layout-appearance#scrolling-on), as a List does now.
- **[Year](/features/year-view)** is new. Nothing of it loads until someone opens it. To leave it out, name
  the others in `views`. A card that names its layouts in `view_switcher_layouts` never gets it by itself.
- **To-dos has another pictogram,** a clipboard. On a phone it stands beside the button the other layouts fold into, and has
  a dot while something is overdue. No setting changes it.
- **The calendar filter's button is gone** on a card with one calendar, as there is nothing to choose. A card of
  two to-do lists or more gains it. One profile with several calendars has the button in place of its one
  chip. `toolbar → legend: false` takes the filter away.
- **The dot on that button** is there only for what someone hid on this device, no longer for calendars that
  [start hidden](/features/header-toolbar#starting-a-calendar-hidden).
- **[Only](/features/header-toolbar#showing-one-profile-with-only)**, which shows one person's events alone, no longer needs a
  to-do list. It is there from two profiles with a calendar on.

### How Tall Your Cards Are

They stay as tall as they were. The upgrade gives a card without a height the line `card_height: auto`, as tall as what it
shows, which the visual editor writes with the first change you save.

When a card shares one height across layouts, [Automatic](/features/layout-appearance#without-a-height) gives it
what its tallest layout needs. Not every card shares a height: a card that stops at its set days, one that only shows
Day Cards, or one that only shows Grid with a set hour height can still size to its content. To use the new defaults
on an existing card, choose **Automatic** under **Layout Defaults → Card Height** and save. In YAML, remove
`card_height: auto` after converting the card to v8; the upgrade adds it back to an unconverted v7 card.

### Pressing a Day

Days open with a press now, which did nothing on most cards before.

- **A tap on a day opens it** [large inside the card](/features/actions#opening-a-day), with one press to come
  back. In a wide month that is anywhere on the day, elsewhere its date. A card with a `day_tap_action`, or a
  `tap_action` that does something, keeps it. The action `none` turns it off, as in the
  block above, and `day-panel` opens a list of the day over the card instead.
- **In a narrow month** a tap still selects a day. A second tap on it opens the day.
- **If you chose Nothing in v7's editor,** days open now too, since that choice wrote no line. Choose Nothing
  again on **Taps & Refresh**.
- **With `add-event`,** the date opens the day and the space around it still adds.
- **Every "+N"** opens the [Day Panel](/features/month-view#the-day-panel), Grid's among the hours too, which did
  nothing before. The panel lists the whole day and offers **Open Day** when there's room to expand it and it isn't open
  already. Year's panel lists only what found no room and doesn't offer that button.
- **A new event starts at 9:00** on any day but today, where it started at midnight or at the hour it was.

### List & Day Cards

Both keep their look but for the names of months, long events, low cards, lanes and dates at the top of a List's days. Columns are called Day Cards now.

- **A List names each month** where it begins, "Jan 2027" in gray with a thin line, but not the current one at the top. If your card sets `month_separator_width`,
  nothing changes: a line stays without a name, and with `0px` a month stays unmarked. The colors your line had are
  written into the card, as v8's own are quieter. `agenda → month_separator_label: false`
  takes the names away. Day Cards have none.

- **A List with a height [scrolls on](/features/layout-appearance#scrolling-on).** A `card_height`, a `height`, the rows of a
  Sections dashboard and full size are filled with days, back and forward without an end, where the list stopped at the last
  of its `days_to_show`. So a card with a height and `days_to_show: 1` shows tomorrow too. `scroll: 'off'` ends the list there
  again. On a card without the toolbar a small **Today** button leads back once somebody has scrolled away.
- **On a phone** such a list fills the card with days as well, but ends there, and then the page scrolls. ‹ and › lead further.
- **Each day of a long event says which one it is,** "Day 2 of 3" in place of "All day", where a card shows the event
  [on every day](/features/multi-day-events#how-each-day-is-shown): in Day Cards, and in a List with
  `split_multiday_events: true`. To hide the time on an all-day trip's days, write
  `show_multiday_allday_time: false`. `show_single_allday_time` no longer does.
- **`show_end_time: false` holds for such an event too:** the day it begins on no longer names the end. Its last day does.
- **A date at the top of its day stands about 6 px lower in a List,** level with the first event's title. That is a
  card with `date_vertical_alignment: top`, or with to-dos on its days. The events of such a day start at the top as
  well, where few events stood in the middle beside the date, and the day can be up to 6 px taller. With `middle`, the
  default, nothing changes.
- **Low Day Cards turn into a list** where a Sections dashboard's rows, a panel view or full size leave
  [no room for a column](/features/column-view#cards-too-low-for-day-cards). Another row brings them back.
- **With lanes, a phone shows two days,** each name in a row over them, where it showed one day beside the names.
  For one at a time, press **−** in the mode button's menu.
- **In Day Cards with lanes,** the dates stand on the card, no longer on a gray band.
- **A card-mod rule for a date** has to do without `>` now, since each date stands in a heading. Write
  `.date-column .day-add-button` for `.date-column > .day-add-button`, and where a press on a day does nothing,
  `.date-column .month` for `.date-column > .month`. In Day Cards with dates to press, write
  `.day-column .column-day-header` for `.day-column > .column-day-header`. A rule that lays out the date's lines belongs on
  `.day-heading`, which holds them.
- **A card-mod rule by position,** such as `.header-container:first-child`, may count one more: a button for the keyboard,
  **Skip to events**, comes first in a card with a toolbar. Name the class alone.

### Grid

Grid, the hour-by-hour layout, now lets you scroll to appointments outside the hours you start with and swipe sideways through days.

- **The whole day is a scroll away on wide cards.** This includes cards you already have, even without a height of their own.
  Grid opens at your usual start hour, and you can scroll up to the start of the day or down to midnight. The start and end hours
  still determine how tall the hours are when Grid fits them to a set card height. If you set an hour height, you may see fewer
  hours at once. Paging keeps the hours where you left them; **Today** and the automatic return to the start bring back the start hour.
- **Look for “1 earlier” or “2 later”** above or below the hours. If Grid draws the whole day, press the count to scroll
  to the events. An event that began earlier keeps its title in view as you scroll into it. If Grid draws only the set hours,
  as on a phone or with `scroll: 'off'`, pressing a count opens the Day Panel, a list over the card.
- **Swipe sideways to browse days.** In Grid's Several Days mode, a short swipe can move a day or two, while a longer or faster one
  can turn a whole page. In Day mode, and in a day you opened from another
  layout, a swipe that changes the date moves one day at a time. The toolbar arrows still turn a page.
  On a card that starts with the week, they show any other pages in that week before moving to the next or previous week.
- **To show only your usual hours again,** open **Grid → How It Opens → Outside These Hours** in the visual editor and choose
  **Stop there**, or use the YAML below. Sideways swipes turn pages instead of sliding through days. In Day mode, swiping over
  lanes that don't all fit still scrolls through those lanes; swipe the heading to change the date.

```yaml
time_grid:
  scroll: 'off'
```

See [Choosing the Hours the Card Shows](/features/grid-view#choosing-the-hours-the-card-shows) for when Grid turns pages instead of sliding.

- **An opened day grows from its column** when you press a visible date in Several Days. The dates move into the row above the open
  day; press a date there to move to that day, or swipe the row to turn a week. Back closes into the last day's column when it is
  fully visible.
- **Grid's Day mode leaves out the date's weather and week-number badges,** with or without lanes. Several Days and event forecasts
  are unchanged. The week row appears where the toolbar has date navigation and there is room for it.
- **[Lanes](/features/lanes) have names** under each date, and their events no longer carry the avatar.
  `lane_headers: never` brings that back.
- **Choose who gets a lane before turning lanes on.** If the toolbar's mode menu grays out **Lanes** for lack of room, use
  **Separate Lanes** there to put some profiles together, then turn **Lanes** on.
- **One day in lanes** has each lane's own all-day events and to-dos under its name. `lane_headers: never` gives them one
  band across all lanes again.
- **A phone shows one day** in lanes, and you swipe sideways to those without room. Before, the card drew a list there.
  `min_days_to_show: 2` brings the list back.
- **Hiding someone with the filter** gives the days that didn't fit back, where it only made the other lanes wider.
- **Large times may cost a day.** With a `time_font_size` in `em` or `rem`, the hours at the side are measured
  as wide as they are, so a card with lanes that was just wide enough may show one day fewer. A smaller
  `min_lane_width` makes room.
- **A new lane is 56 pixels wide** at least over several days, so that a name fits. A card that draws lanes already
  keeps 40. For more days on a new one, write `min_lane_width: 40`.
- **An hour keeps its height** whatever all-day events a day has, on a card with a height. Before, more of them made the
  hours lower.
- **One day opens at now,** or at its first event on another day, where its hours are much taller than a card with a
  height of its own, which opened at `start_time`.
- **On a low card** the all-day events take a third of the room at most, and where less than two hours would stay
  in view, the dates take one line.
- **Overlapping events keep a title.** Where a narrow day has no room for all, the rest is a "+2" beside them.
- **Short events** show two lines of title, then when they start.

### Month

Every month looks much as before, with a few more events named on a low card.

- **Today's tile is larger** in a wide month. No setting changes it.
- **In Day List, the selected date changes without shifting the calendar.** The old date's highlight shrinks and the new one
  grows. If your device is set to reduce motion, the highlight switches instantly.
- **Opening a day from the month brings its dates along.** Where the week row is drawn, the dates move into place over the open day
  and back when you close it.
- **A low month names more events.** Where a day has room for three lines or fewer, its last one holds an event and
  "+7", not "+8 more" alone.
- **A narrow month shows a 1st as its number alone,** in the coming weeks too, where it said "Dec 1". The heading and the
  dates in the list name the month. Its weekend dates are as dark as the others, and a long event says "Day 1 of 3" in
  the day's list.
- **[Coming weeks](/features/month-view#weeks) scroll inside the card** where it is tall enough, one after the
  other. `month → scroll: 'off'` turns pages again. Their heading is the month the first week ends in, so
  a week from November 30 reads December.
- **Beside open to-do lists,** a card narrower than about 870 pixels draws the month small as before, and the list under
  it now goes on day after day. `month → scroll: 'off'` shows one day at a time there too.
- **In a height you gave it,** or the rows of a Sections dashboard, the list under a narrow month goes on as well, but for a
  phone. The same line keeps it to one day.
- **A month too low for its days** in a Sections dashboard, a panel view or full size is drawn small, with
  [the list of its days](/features/month-view#day-list) beside or under it. On a dashboard, the list under Full Month's weeks
  ends with those weeks so you can keep scrolling the dashboard. It can still scroll on at full size, in a panel view the card
  fills, or if the open to-do sidebar alone moved the list under the weeks.
- **[Week numbers](/features/month-view#week-numbers)** no longer make the month narrow sooner. At the default settings, Month
  opens wide from 594 pixels if it has enough height. Once it has shown its narrow form, it widens again at 622 pixels.
  `month → min_day_width` moves both widths.

### Opening a Month From Year

When the layout switcher offers Month, press a month's name in [Year](/features/year-view#looking-closer) to open the whole month.
If there isn't room for it, you get the Day List instead. The back button, such as **← 2027**, returns to Year where you left it.
If you paged to a different month, it shows that month in Year instead. This doesn't change how Month opens from the switcher.

### Full Size

Full size remembers more, and a press on a day does something else there.

- **It opens the way you left it,** in the layout last picked there on that device. A day you press still opens it
  as `overlay` says.
- **A tap on a day opens the day,** where it added an event. Grid's hours still add. The action `add-event` under
  `overlay → day_tap_action` brings the old way back.
- **On a phone, the list under a month** goes on from day to day. `scroll: 'off'` under `month → day_list` shows one day at
  a time.

### Everywhere

These hold for every layout.

- **A `scroll` line counts now,** at the root of your card or under `month`. No version before v8 read one, so an old card
  that holds it did nothing with it.
- **An all-day event past its `allday_expires_at`** is dimmed where past events are shown, including in Grid, Month and Year.
  Grid can [fold expired single-day events into "+2 more"](/features/grid-view#all-day-events), grouping them per lane where
  the all-day rows are split by lane. Multi-day events don't fold this way. Without that option, the calendar's events last
  until midnight after their last day.
- **What scrolls fades at its edge** where more waits, in place of a "+N more" floating over the narrow month's list.
  No setting changes it.
- **Lists that scroll vertically no longer snap to a date after a fling.** They can stop partway through a day or week.
  A slow stop close to a day or week boundary can still settle onto it.
- **Round profile and list pictures have matching accent rings.** The tint follows the profile or list color in the calendar
  filter, lane headings, to-do lists and editor. The ring is thinner around smaller pictures.
- **Profile names stay readable in the editor.** If a move empties a profile, its row and removal notice keep the name you saw
  before the move. An unnamed profile with no sources shows its ID as words rather than a raw YAML identifier.
- **A layout picked from the switcher's menu slides in,** as on a phone, from the side its button would be on. It
  faded in place before.
- **Each device keeps its choices when you edit the card,** but for one about the very setting you change.
  Before, any edit brought every device back to the start. The
  [reset button](/features/header-toolbar#resetting-the-card) does it for one device; see
  [What Each Device Remembers](/features/header-toolbar#what-each-device-remembers).
- **To-dos of a profile with `lane: false`** are on their days now, [across all lanes](/features/lanes#across-all-lanes), where
  they were in the sidebar alone. If the profile has calendars too, it keeps its lane, and its to-dos stand there. To keep a
  list off the days, write `show_in_calendar: false` on it.
- **A profile somebody may not see,** by its [conditions](/features/people#who-sees-a-profile), is no longer offered to them
  under **Assigned to**, nor named on a to-do.
- **A to-do you can't check off** has [a lock](/features/todos#what-each-list-can-do) in place of its circle.
- **On a card lower than about 400 pixels** the to-do sidebar ends inside the card and scrolls, where the card was
  cut off. Beside one day of Grid's lanes it opens by itself while more than half of them stay whole.
- **An outlined all-day pill** (`allday_badge_style: outline`) has its words in a darker or lighter shade of the calendar's
  color, so that they can be read. The frame keeps the color. No setting changes it.
- **A screen reader says whose an event or a to-do is,** also on a card without avatars and labels. Nothing looks different.
- **A shortened month has no dot,** "Dez 2026" in German.

### Where Each Old Line Went

You don't have to change a line: the card reads the old ones, and the visual editor writes the new ones the first
time you save. This is for YAML you keep by hand. The same goes for lines under `overlay:`.

| In v7                                                                | In v8                                                                                                         |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `view: list`                                                         | `view: agenda`                                                                                                |
| `view: column`                                                       | `view: agenda` and `agenda → mode: day_cards`                                                                 |
| `view: grid`                                                         | `view: time_grid`                                                                                             |
| `list`                                                               | `agenda → list`; what only a List reads, such as `compact_events_to_show`, may stand in `agenda`              |
| `column`                                                             | `agenda → day_cards`; what List and Day Cards share, in `agenda`                                              |
| `time_grid → min_day_width`, `min_days_to_show`, `min_days_fallback` | `time_grid → days → min_day_width` and so on                                                                  |
| `month → start: week`                                                | `month → mode: weeks`                                                                                         |
| `month → weeks: 4`                                                   | `month → weeks → count: 4`                                                                                    |
| `month → narrow_card_height`, `narrow_card_max_height`               | `month → day_list → narrow_card_height` and so on                                                             |
| `toolbar → view_switcher_layouts: [list, column, grid]`              | `views: [agenda, time_grid]`                                                                                  |
| `toolbar → view_switcher_layouts: [list, grid]`                      | the same, and `agenda → modes: [list, summary]`; add `column_list` to offer [that](/features/column-list) too |
| `todos → view_in: full_size`                                         | `views` without `todos`, and `overlay → views` with it                                                        |
| `entities`, `todo_lists`                                             | `calendars` and `todo_lists` of each entry in `profiles`                                                      |
| a calendar's `accent_color`                                          | its `color` under a profile                                                                                   |
| a calendar's `color`                                                 | its `event_color` under a profile                                                                             |
| `weather` with an `entity`                                           | `weather_entity`, and `weather` in each layout's block                                                        |

Then write `config_version: 8`, and `card_height: auto` on a card without a height, which keeps it
[as tall as it was](#how-tall-your-cards-are). Keep the original YAML if you need to go back to v7.
**One thing changes with the version:** a value for the whole card now reaches every
layout that has none of its own. Before, Day Cards, Grid and Month kept some defaults over it, such as Grid's 12px
titles. To keep one, write it in that layout's block, as the editor does for you:

```yaml
config_version: 8
event_font_size: 16px
time_grid:
  event_font_size: 12px
```

### Four Rare Lines Mean Something Else

Few cards have one of these lines. If yours does, look at it after the update.

- **`overlay → days_to_show: 1`** is one day in the layout full size opens in. Switch to another there, and it shows the
  days it shows on the card. For one day everywhere, write it in each layout's block under `overlay`.
- **`view: time_grid`, `agenda` or `year`** is a layout now. v7 didn't know them and opened List.
- **`action: overlay` for a day under `overlay`** ran nothing and is left out, so a tap on a day opens it.
- **`config_version` under `overlay`** is ignored. v7 asked for a newer version there.

### One More File for Manual Installs

If you installed by hand, replace all the release files together. Keep `calendar-card-pro.js`, `dialogs.js` and
`editor.js` in the same folder, from the same release. `dialogs.js` is new and holds what a press opens; without it a
press shows "Couldn't load: dialogs.js".

The other files can stay out if you don't use what they provide: `year.js` for Year, `todos.js` for to-do lists,
`zone.js` for a time zone different from the browser's, and the matching language files for the card and visual editor
where their language isn't built in. Update any of these you use from the same release. Marketplace and HACS download
all the files for you; see [Manual Installation](/guide/installation#manual-installation).

## 🪪 Upgrading to Profiles in v7.2

v7.2 puts a card's calendars and to-do lists under [profiles](/features/people). A card written
for an earlier version keeps working: the card reads its `entities`, `todo_lists` and
`identities` as profiles each time it loads, in memory, and your YAML stays as it is. The few
things that look different, such as avatars on the filter's chips and lists in profile order, are
listed under [Older Configurations](/features/people#older-configurations). What else v7.2 changes on
a card you already have, such as a new to-do that starts without a date, is under _Changes to
Existing Cards_ in the [release notes](/RELEASE_NOTES#calendar-card-pro-v720).

### Conditions Belong on the Profile

If you move a card from `entities` to `profiles` by hand, move each calendar's `visibility` to its
profile. `visibility` written on a calendar inside a profile does nothing, and the calendar is shown.
The visual editor moves it for you; see [Who Sees a Profile](/features/people#who-sees-a-profile).

### The Editor Writes the New Format

The first change you make to an older card in the visual editor writes its calendars and lists under
`profiles:`, once you press **Save**. Until then nothing is stored, and Undo back to where you
started gives the card back as it opened.

### Update Rather Than Going Back

A card saved with `config_version: 7` is read only by v7.2 and later. v7.1.0 draws a notice in its
place, saying the card was saved with a newer version and asking you to update Calendar Card Pro,
and v7.0.0 and earlier show their error for a calendar that is not found, because neither reads
`profiles:`. So once the editor has saved a card, update every browser and dashboard that shows it
rather than installing an earlier version.

To keep a way back, copy your YAML before you change a card in the visual editor, from the
dashboard's **Raw configuration editor**. A card's own **Show code editor** works too. Pasting that YAML back into an earlier version restores
the card, and a card never saved by the v7.2 editor keeps its old YAML; see
[Going Back to v6.2](#going-back-to-v62) for how to install another version. Either way, a device that
has shown the card on v7.2 starts over with what it remembered, such as hidden calendars, the layout
and the sidebar's width.

## 🚀 Upgrading From v6.2 to v7

v7 adds [to-do lists](/features/todos) beside the calendars and changes how a few things look and
behave on a card that already exists. Nothing in your YAML is rewritten: the editor leaves a
`config_version: 6` card as it is, v7 adds no migration of its own, and no option was renamed or
removed.

### Install the Language File for Manual Installs

The card's own words now live in one file per language, `calendar-card-pro-<code>.js`, beside
`calendar-card-pro.js`. An install through the Marketplace or HACS downloads all of them for you. A manual install needs the card's file for the language the card is drawn in, such as
`calendar-card-pro-de.js` for German; without it the card draws in English. English itself needs
no extra file. A card with [to-do lists](/features/todos) also loads `todos.js`, which a manual
install copies as well. See [Installation](/guide/installation#manual-installation) for the file
list.

### The First Draw Can Wait a Moment

A card waits up to 1.5 seconds before its first draw for the files it needs: its language file,
and `todos.js` where it has to-do lists. On a fast connection that is a few milliseconds and
nothing shows; on a slow one a card draws late rather than first in English and then again. A
file that has not arrived after the 1.5 seconds does not hold the card any longer: it draws in
English, or without its to-dos, and fills in once the file arrives.

### Calendar Labels Lead Banners & Bars

A calendar with a [label](/features/core-settings#available-options-for-entity-configuration-objects)
now shows it before the title on Grid's all-day banners and on Month's multi-day bars, as a line
in the List and Columns views already did. Both used to show the title alone. A calendar with no
`label` draws none.

### The All-Day Band Gives Its Last Row to "+N More"

When the banners of a day do not all fit within [`allday_band_max_rows`](/features/grid-view#all-day-events)
rows, v6.2 dropped the ones past the cap and drew nothing for them. Now the last row of that
day shows "+N more", counting the banners it cannot show, and a press on it opens the
day's panel. That row holds no banner of its own, so a day with "+N more" has one banner row
fewer than in v6.2. A banner is drawn only where every day it spans has room for it, so a long banner that
does not fit on one of its days is counted on each of them. Raise the option to give the banners their rows back:

```yaml
time_grid:
  allday_band_max_rows: 4
```

### Time Fields Step by Five Minutes

The popover's start and end times, and a to-do's due time, now move in steps of five minutes by default.
[`minute_step`](/features/actions#minute-steps) changes that, and `minute_step: 1` brings back
the single minutes v6.2 offered:

```yaml
minute_step: 1
```

### Details Open Beside the Whole Row

A press on an event opens its details beside the event's whole row, its accent bar included, in
Columns, the wide Month's lines, the Day List and the Day Panel, rather than beside the words
you pressed. Where no side of the row has room, they open beside its words, as before. See
[Event Details](/features/actions#event-details).

The [Day Panel](/features/month-view#the-day-panel) also stays open now: a press on an event, or
on the day's name to add one, opens its details above the panel, and Escape or Back returns to
the day. v6.2 closed the panel first.

### A Press in the Narrow Month's Day List Is Stricter

On the narrow Month, a press on the day's name over its list runs
[`day_tap_action`](/features/month-view#the-narrow-month), `add-event` included. Where that day action is active, a press between
or under the list's rows, on a day that has rows, runs nothing, not even the card's `tap_action`,
so a tap that just misses a row never starts a new event or leaves the page. Where the day action
runs nothing, such a press is the card's `tap_action`, as anywhere off the days. A day with no rows
still runs `day_tap_action`, and a tap on a day only selects it.

### Countdowns Move Whole in Columns

A countdown that fits its line now moves under the time as one phrase. Only a phrase wider than
the column wraps between its words, and the middot stays at the end of the line before. v6.2
could wrap the countdown between its words. See
[Progress Bar & Countdown](/features/column-view#progress-bar-countdown).

### Columns Stay Columns on a Phone

With the toolbar's date navigation, a column card now drops days down to one before it draws a
list, where v6.2 stopped at two. A card with [lanes](/features/lanes) therefore shows today with a
row per calendar on a phone, where v6.2 drew a list. A card without date navigation keeps every
day or draws a list, as before. To keep v6.2's two days, set `min_days_to_show` in `column:`:

```yaml
view: column
column:
  min_days_to_show: 2
```

Where a card does draw a list in place of the layout picked, the layout switcher now marks List, so
it always marks what it shows; v6.2 kept marking the layout picked. And the sidebar's Automatic
setting opens it beside Columns or Grid only where three days, or all of a shorter range, stay
beside it, so a week of columns
under about 760 px keeps its days and leaves the sidebar to its button. See
[Showing Fewer Columns on Narrow Cards](/features/column-view#showing-fewer-columns-on-narrow-cards).

A card with `min_days_fallback: cramp` in `column:` or `time_grid:` no longer narrows its days to
fit. Each keeps `min_day_width`, and the days scroll sideways, the hours or each row's name staying
at the start, and a grid's dates stay at the top while its hours scroll, as in any grid; v6.2
squeezed Columns until the dates overlapped, and gave a grid day 2rem and let its dates scroll
away. In the editor, **When Too Narrow** offers three choices: **Keep the days, scroll sideways**
now holds v6.2's **Custom**, with **Down To**, and **Below That** is gone. See
[When Even the Fewest Columns Will Not Fit](/features/column-view#when-even-the-fewest-columns-will-not-fit).

### Layouts Slide in

The new layout slides in from the side of the button you chose, like a page turn. In v7 a pick from
the collapsed menu faded in place; since v8 it slides in too. With reduced motion on, both changes
happen at once.

### The Popover Follows Your Theme's Primary Color

The event popover drew its accent, in Save, links and focus rings, in a fixed blue. It now follows
your theme's `--primary-color`, darkened or lightened only as far as text and rings need to read
on the glass. Browsers that cannot clamp it that way mix it toward black or white, or fall back to
the panel's text color. The search panel's accent follows it the same way. See [Colors From Your Theme](/features/theming#colors-from-your-theme).

### This Weekend Follows Home Assistant's Weekend

If you tried a v7 beta: a to-do's [**This Weekend**](/features/todos#adding-from-a-list) now picks
from the weekend the calendar shades, which follows the country set in Home Assistant, or its
language when no country is set. The betas took it from the card's language, so where the two
disagree, as in an Israeli home running Home Assistant in German, it now picks another day. Set
the country under **Settings → System → Home information** if your weekend comes out wrong.

### Overdue Counts Earlier Days Only

If you tried a v7 beta: a [to-do](/features/todos#today-in-sections) due earlier today no longer
lights the sidebar button's overdue dot or adds to overdue counts. It stays in Today with
**9:00 has passed** and becomes overdue at the start of the next local day. v6.2 did not show
to-dos.

### Going Back to v6.2

v7 saves no new `config_version` and renames no option, so the YAML of a card stays valid for
v6.2. Options v6.2 does not read stay in it, unused: v6.2 draws no to-do lists and has no
`minute_step`. A card with calendars and `view: todos` draws as a list there, and a card built only on to-do lists, with no calendars, shows v6.2's error
for a missing calendar.

To install v6.2.0:

- **Home Assistant 2026.11 or later:** **Settings → Marketplace → Calendar Card Pro → ⋮ →
  Install another version → v6.2.0**. If you chose **Include pre-releases** in the same menu,
  choose **Exclude pre-releases** as well.
- **Home Assistant 2026.10 or earlier:** **HACS → Calendar Card Pro → ⋮ → Redownload → Need a
  different version? → v6.2.0**, and turn off the card's **Pre-release** switch if you turned it
  on.

Then reload the browser. On a manual install, the files v7 added, its language files
(`calendar-card-pro-de.js` and the others), `todos.js` and `zone.js`, stay in the card's folder if
you copy v6.2's files over it; v6.2 never loads them.

## 🔙 Upgrading From v5.3 to v6

v6 keeps every card written for v5 working, but a major release changes some things on a card you
already have. This section lists them, starting with the one that matters most on a shared
screen.

### Before You Upgrade

Back up each dashboard's YAML first: edit the dashboard, open **⋮ → Raw configuration editor**
and copy everything. Going back to v5.3 is possible, but a card the v6 editor has saved needs a
hand edit to look as it did (see [Going Back to v5.3](#going-back-to-v53)).

### Hidden Fields Now Show in the Event Details

Since v6 a tap on an event opens its details, and the details show the whole event: its
location and description included, even where the calendar hides them in its rows.

```yaml
profiles:
  - calendars:
      - entity: calendar.anna
        private: true
```

- **`show_location: false` and `show_description: false`** on a calendar, **Never Show** in the
  visual editor, used to keep that field out of the event details as well as the rows. They now
  hide it in the rows only.
- **`private: true`** is what keeps a calendar's events to themselves: the card shows **Private**
  in place of their title, location and description, in the rows and in the details, and the
  details open read-only. See
  [Keeping a Calendar Private](/features/core-settings#keeping-a-calendar-private).
- **Opening an event with a place in its location** sends that name from your browser to
  Open-Meteo's geocoding service, to draw a map; see
  [Maps & Locations](/features/actions#maps-locations). A private calendar sends nothing.
- **To keep the old tap**, add `event_tap_action: { action: none }`; a tap on an event then does
  what a tap on the card does, and nothing opens.

### What Else Changes on an Existing Card

These hold for a card written by hand as well as one the editor saved. Each names the option
that brings the old behavior back.

#### A Tap Opens the Event

`event_tap_action` now defaults to `details`, so a tap on an event, or Enter on one, opens it in
the card's popover in every layout. Before, a tap on an event was a tap on the card.

- A tap on an event no longer runs `tap_action`, such as `expand` or `navigate`; the title and
  the space around the events still do.
- Enter on an event no longer runs `event_hold_action`; a hold still does.
- `open_links` no longer draws links in event rows, since the popover has them.
- In Grid, an event on a calendar that allows changes can be dragged to another time, and a
  message offers Undo for a few seconds after a single event moves.
- Only **Save** keeps a change made in the popover. Closing it with Back, the backdrop or Close
  now throws the change away; in v5 those saved it.
- The popover offers **Edit** and **Delete** where the calendar allows them;
  `allow_event_edit: false` and `allow_event_delete: false` keep it read-only.

To keep a card as it was, add `event_tap_action: { action: none }`, or set **Event Tap Action**
to Nothing on the editor's **Taps & Refresh** page. See
[Tapping an Event](/features/actions#tapping-an-event).

#### Columns Give Way a Day at a Time

With the toolbar's date navigation, a column card too narrow for all its days used to turn into
a list as soon as one day did not fit. It now drops one column at a time, always keeping today,
down to two, and draws a list only below that; the arrows and a swipe page to the days dropped.
A card without date navigation still keeps every day or draws a list, as in v5. To keep the v5
behavior with the toolbar, set `min_days_to_show` in `column:` to your number of days:

```yaml
view: column
days_to_show: 7
column:
  min_days_to_show: 7
```

See [Showing Fewer Columns on Narrow Cards](/features/column-view#showing-fewer-columns-on-narrow-cards).

#### The Layout Switcher Offers Month

A card showing the toolbar's layout switcher now offers Month beside List, Columns and Grid, and
loads six weeks of events so it is ready to switch. A layout too wide for the card is no longer
dimmed. To offer the three it offered before, and load only the card's own days:

```yaml
toolbar:
  show: true
  view_switcher_layouts: [list, column, grid]
```

See [Switching Between Layouts](/features/header-toolbar#switching-between-layouts).

#### Heights in Grid

A Grid with a height of its own uses its room differently.

- Under a short fixed `height`, Grid used to squeeze its hours until events were clipped. An
  hour now stays at least `24px` tall, or `hour_height` where that is smaller, and below that
  the events area scrolls.
- Where a Sections dashboard's Layout tab gives the card a number of rows, Grid fits its hours to
  them.
- While the hours scroll, the day headers and the all-day band stay at the top.

See [Height in Grid View](/features/layout-appearance#height-in-grid).

#### Colors & Lines

A few colors and lines are drawn differently.

- **The week-number pill** above this week now takes the light wash of today's date tile, with
  its number in a deeper shade. For the v5 look, set:

  ```yaml
  week_number_background_color: 'color-mix(in srgb, var(--primary-color, #03a9f4) 31%, transparent)'
  week_separator_color: 'color-mix(in srgb, var(--primary-color, #03a9f4) 31%, transparent)'
  week_number_color: 'var(--primary-text-color)'
  ```

- **The rule under the date row** in Columns and Grid is the theme's text color at 18%, and
  Grid's day, hour and all-day rules are the divider color at 75%. For the v5 lines:

  ```yaml
  column:
    day_header_separator_color: 'var(--divider-color)'
  time_grid:
    day_header_separator_color: 'color-mix(in srgb, var(--divider-color) 50%, transparent)'
    day_separator_color: 'color-mix(in srgb, var(--divider-color) 50%, transparent)'
    hour_line_color: 'color-mix(in srgb, var(--divider-color) 50%, transparent)'
    allday_band_line_color: 'color-mix(in srgb, var(--divider-color) 50%, transparent)'
  ```

Colors you set yourself are drawn as written. See
[Week Numbers & Visual Separators](/features/layout-appearance#week-numbers-visual-separators)
and [Grid Lines](/features/grid-view#grid-lines).

#### No Option Freezes the Old Defaults

`config_version`, which the editor writes, says which layout format a card's YAML is in. It
decides how the editor reads top-level values when it opens a card, not which defaults the card
uses. A card without it gets every change on this page, as one with it does.

Starting in v7.1, a card saved with a newer configuration format shows an update notice instead
of loading its calendars or to-do lists.

#### A File per Editor Language

The editor's translations ship as a file per language, such as `editor-de.js` for German. The
Marketplace and HACS install them all. A manual install needs the file for each language its
editor uses; without it the editor opens in English. See
[Manual Installation](/guide/installation#manual-installation).

### Going Back to v5.3

v5.3 reads a card v6 saved without breaking, but leaves out what it does not know. Five things
need attention.

1. **Private calendars are shown in full.** v5.3 ignores `private: true`, so every title,
   location and description of a private calendar shows again. **Before you go back, remove
   those calendars from the card, or remove the card.**
2. **Weather disappears** from a card the v6 editor converted. Put the top-level block back, with
   the options of the layout you use most:

   ```yaml
   # Saved by the v6 editor
   weather_entity: weather.home
   list:
     weather:
       position: date
       date:
         show_conditions: true
         show_high_temp: true
   ```

   ```yaml
   # What v5.3 reads
   weather:
     entity: weather.home
     position: date
     date:
       show_conditions: true
       show_high_temp: true
   ```

   v5.3 ignores the leftover `weather_entity` and layout `weather:` lines, and v6 reads its own
   again if you come back.

3. **The card loses its height.** v5.3 ignores `card_height` and `card_max_height`, so the card
   grows with its events again. When v6's editor sets **Card Height** to Fixed or Maximum, it
   clears that layout's `height` and `max_height`, so nothing is left for v5.3 to read, and
   v5.3's editor deletes a top-level `card_height` and `card_max_height` when it saves. Add
   `height` or `max_height` back; in v5.3 they size the events area under the header, so set
   them smaller than the whole card by its title and toolbar.
4. **Start hours are ignored.** v5.3 has no `starts_after` or `starts_before`, so a calendar
   narrowed by them shows all its events again, and a calendar listed twice to divide its events
   by hour shows every event in both entries.
5. **The visual editor will not open the card.** v6's editor saves `config_version: 6`, and v5.3's editor shows This Card Uses a Newer Configuration for it. After going back to v5.3, set `config_version: 5` in YAML to edit with v5.3's editor; the card itself keeps working.

A card set to `view: month` opens as a list in v5.3. Everything else v6 added stays in the YAML,
unused, and v5.3's editor keeps it, apart from the top-level heights in point 3.

To install v5.3.0:

- **Home Assistant 2026.11 or later:** **Settings → Marketplace → Calendar Card Pro → ⋮ →
  Install another version → v5.3.0**. If you chose **Include pre-releases** in the same menu,
  choose **Exclude pre-releases** as well.
- **Home Assistant 2026.10 or earlier:** **HACS → Calendar Card Pro → ⋮ → Redownload → Need a
  different version? → v5.3.0**, and turn off the card's **Pre-release** switch if you turned it
  on.

Then reload the browser. The editor's language files (`editor-de.js` and the others) stay in the
card's folder; v5.3 never loads them.

::: details Why Excluding Pre-Releases Alone Does Not Go Back
Excluding pre-releases only stops new ones from being offered. A v6 beta already installed stays
until a newer stable version is out, so pick v5.3.0 under **Install another version** as well.
:::

## ✏️ What the Editor Does on Opening

v8's visual editor opens a card from any earlier version and changes nothing. Your first change
writes the whole card in the current format, and **Save** keeps it; see
[Adopting the Layout Format](/features/editor#adopting-the-layout-format).

- **Weather** written before v6, a top-level `weather:` with an `entity`, becomes
  [weather per layout](/features/weather#weather-per-layout): the entity moves to
  `weather_entity`, and Agenda and Grid each take the old options as their own `weather:`,
  Agenda's for List and Day Cards alike. The card looks the same.
- **A calendar with `show_location: false` or `show_description: false`**, on a card saved before
  v6, is named as the editor opens, with **Make It Private**.
