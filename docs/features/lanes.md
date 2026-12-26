# Calendar Lanes

Calendar lanes give each [profile](/features/people) a fixed place in every day, so you can see
whose plans are whose at a glance. List view draws a column for each profile beside its dates,
column view a row for each profile across its days, and grid view a slice of every day's hours. A
profile's events stay in its place on every day, even when it has nothing on and the others are
busy.

## 🏊 A Lane per Profile

Turn lanes on with `lanes`. Each profile gets its own lane, holding all its calendars, in the order
of `profiles`. Its header shows the profile's avatar, such as a person's picture, and its name, so
the lane says whose it is:

```yaml
type: custom:calendar-card-pro
view: list
days_to_show: 5
lanes: true
config_version: 7
profiles:
  - name: Anna
    person: person.anna
    calendars:
      - calendar.anna
      - calendar.anna_work
  - name: Ben
    person: person.ben
    calendars:
      - calendar.ben
  - name: Family
    calendars:
      - calendar.family
```

| Option                  | Type    | Default  | Description                                                                                                                                 |
| ----------------------- | ------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `lanes`                 | boolean | `false`  | Give each profile a fixed place in every day in list, column and grid view. Set it at the top level or in one layout's block                |
| `min_lane_width`        | number  | `112`    | Narrowest a lane may be, in pixels, in list view; grid view's default is `56`. See [How Narrow a Lane May Be](#how-narrow-a-lane-may-be)    |
| `list → lanes_fallback` | string  | `scroll` | What list view does once its lanes no longer fit: `scroll` scrolls them sideways under the dates, `list` draws the plain list without lanes |

- Lanes are drawn in list, column and grid view. Month view draws none, and with `lanes` off,
  which is the default, every layout draws the card as it always has.
- A lane's order is the order of the profiles, on the editor's **Profiles**; a lane that
  holds to-do lists and no calendar comes after the others.
- Two profiles can share a lane, and a profile's to-do lists stand in its lane too; see
  [One Lane for Several Calendars](#one-lane-for-several-calendars) and
  [To-do Lists in a Lane](#to-do-lists-in-a-lane).
- In the visual editor, open a layout's **Event Appearance** page and turn on **Calendar Lanes**
  under **Calendars Side by Side**.

::: details Which Profiles Get a Lane

- Every profile keeps its lane on every day, so lanes never move.
- In grid view, a lane whose calendars keep only all-day events, through
  [`event_type: all_day`](/features/filtering#separating-all-day-from-timed-events), is left out,
  since its events are all in the all-day band. List and column view draw all-day events in their
  lane, so there it stays.
- A profile hidden by the [calendar filter](/features/header-toolbar#showing-hiding-calendars)
  takes its lane with it, and the other lanes widen. A profile its
  [visibility conditions](/features/people#who-sees-a-profile) hide takes its lane with it too,
  for the people who do not see it. Where others share its lane, the lane stays for them, under the
  name and avatar of the first of those they see. A lane with a name of its own, such as `lane: Kids`,
  goes once they see none of its calendars, with the to-dos in it.

:::

## 🎛️ Lanes in Some Layouts Only

`lanes` set inside a layout's block applies to that layout alone, over the card's own, so a card
that switches layouts can draw lanes in some and not in others:

```yaml
view: list
lanes: true
column:
  lanes: false
```

This card draws a column per profile in list view, a slice per profile in grid view, the plain
columns in column view, and its month as always. In the visual editor, turn **Calendar Lanes** on
or off on each layout's own **Event Appearance** page.

Viewers can turn Grid's lanes on and off for their own device, in the
[mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn)'s menu. To keep them as you set
them, turn off **Lanes On and Off** on Grid's Which Events page, or write `time_grid → lanes_switch: false`.

## 📜 A Column per Lane in List View

In list view, each lane is a column beside the dates, under a header naming it, so each day
reads across as a row and each profile down as a column:

```yaml
view: list
lanes: true
```

- Each header shows its profile's avatar, then its name; see
  [Telling Lanes Apart](#telling-lanes-apart). A header too narrow for the name shows the avatar
  alone.
- A day with nothing on in any lane, under
  [`show_empty_days`](/features/event-content#calendar-events-display), shows its notice once,
  beside its date and across the lanes: its words alone, without the accent bar and tint an
  event has, and still beside the date while the lanes scroll. A lane that is empty on a day
  others have events stays blank.
- With [week numbers](/features/layout-appearance#week-numbers-visual-separators) on, the first
  week's number stands in the row of headers, over the dates and level with the names, so the
  first day starts right under them. A week starting further down keeps its number on the week's
  rule, as in the plain list.
- On a card with a height of its own, such as
  [`card_height`](/features/layout-appearance#card-dimensions-scrolling), the row of headers stays at the top
  while the days scroll under it.
- The lanes share the card's width. Where they no longer fit, they scroll sideways, as
  [How Narrow a Lane May Be](#how-narrow-a-lane-may-be) describes.

## 🗄️ A Row per Lane in Column View

In column view, each lane is a row across the days, named at its start, so a week reads as a
chart with a row for each person:

```yaml
view: column
days_to_show: 7
lanes: true
```

- The headers stand in a narrow track before the first day, each with its lane's avatar over its
  name, which takes two lines before it is shortened to fit.
- **On a phone each name stands over its row instead**, avatar and name on one line, so two days fit
  side by side. That is wherever the track would leave no room for two days, below about 420px at
  the default `min_day_width`.
- Each row is as tall as its fullest day, so a lane's events line up across the week.
- A day with nothing on in any lane says so once, down its lanes, in the same quiet words as
  in list view.
- On a card with a height of its own, the dates and their week numbers stay at the top while the
  lanes scroll under them, as list view's row of headers does.
- The track takes 72px of the card's width, so a narrow card shows one column fewer a little
  sooner; see [Showing Fewer Columns on Narrow Cards](/features/column-view#showing-fewer-columns-on-narrow-cards).

## 🧾 Lines Between Lanes

List and column view draw their lanes as one ruled sheet, so a day and a person's lane are told
apart at a glance: a line closes the row across the top, a light line runs between two lanes
the whole way through, and the days are ruled across them. `lane_separator_width` and
`lane_separator_color` set the line between two lanes:

```yaml
lanes: true
lane_separator_width: 2px
lane_separator_color: '#03a9f440'
```

| Option                 | Type   | Default                                                     | Description                                                                               |
| ---------------------- | ------ | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `lane_separator_width` | string | `1px`                                                       | Width of the line between two lanes, from the top row to the last day; `0px` removes it   |
| `lane_separator_color` | string | `color-mix(in srgb, var(--divider-color) 75%, transparent)` | Color of that line, the card's rule between parts of one whole, as month view's cells are |

- The top row holds the lanes' pictures and names in list view, on a light band, and the days' dates in
  column view, on the card itself. It starts and ends where the toolbar does. A line in the card's
  header-rule color closes it, and another stands between the dates (list) or the names (column) and
  the first lane or day.
- Days are ruled by [`day_separator_width`](/features/layout-appearance#week-numbers-visual-separators).
  Left unset, a layout drawing lanes draws a quiet rule between two days, in the header rule's
  color, a little stronger than the line between lanes. `day_separator_width: 0px` removes it,
  and any other width draws your own rule in `day_separator_color` instead, as week and month
  rules take a day rule's place where they fall.
- An event and its accent bar, and the dates beside the lanes, keep 8px from the line on either
  side of them. The last lane in list view, and the last day in column view, end where the top row
  does.
- On a card whose [to-do lists](/features/todos#in-a-profiles-lane) put to-dos on its days, every
  list lane and every column day starts 4px farther from the leading rule so the hover highlight
  clears it. A large check ring can add more room, and in list view with untinted events so can a wide line. To-do and event titles stay aligned, and
  `min_lane_width` and `min_day_width` still apply to the space left for content.
- Beside the [sidebar](/features/todos#the-sidebar), list view's band has its top corners rounded as
  the sidebar's lists are.
- In column view, a day's, a week's or a month's rule runs down the lanes only, under the dates,
  where a week's number marks where its week starts. Where the names stand over the days, no rule
  crosses them.
- In a lane, an event's [forecast](/features/weather#weather-in-the-list-layout) and
  [progress bar](/features/event-content#progress-bar-display) each take a row of their own,
  and a [countdown](/features/event-content#countdown-display) follows the time after a dot as in
  column view.
- A lane whose calendar [couldn't be loaded](/features/performance#when-a-calendar-fails-to-load) says
  "Unavailable" beside its name, with a **Retry** button. In grid view it says so in the lane's hours,
  which are shaded. The line at the card's foot says it instead where the card still shows its events
  from before, where the hours have no room for the words, and where the lane holds a timed to-do on the
  first day.
- Both options can be set at the top level or in `list:` or `column:`. Grid view draws no line
  between its slices.

In the visual editor, Lane Rule Width and Lane Rule Color are on a layout's **Size & Spacing**
page under **Between Lanes**, once **Calendar Lanes** is on in that layout.

::: details While Lanes Scroll Sideways

- The dates keep their own ground, so the lines pass under them, and the line beside the dates
  stays with them.
- On a card with a height of its own, the band stays at the top while the days scroll under it,
  as the row of headers always does.

:::

## 🕐 A Slice per Lane in Grid View

In grid view, each lane is a slice of every day's hours, and its timed events stay in it:

```yaml
view: grid
days_to_show: 5
lanes: true
```

- Events that overlap within one lane share its slice, arranged as
  [`overlap_layout`](/features/grid-view#overlapping-events) says. A lane never takes room from
  another.
- Over several days, all-day events stay in the
  [all-day band](/features/grid-view#all-day-events) every lane shares, above the hours. On one day
  alone, each lane has its own all-day events and to-dos under its name, and its own "+N more".
- Under each date, every lane shows its profile's avatar and name, and its events leave the avatar
  out. A name that doesn't fit is cut with "…"; where fewer than about three letters would fit, the
  avatar stands alone. On a card so low that the names scroll out of view with the date, as under
  very large text, the events keep their avatars.
- On one day alone, a lane whose lists hold overdue to-dos counts them beside its name. Press the
  count to see them. A lane with nothing on stays blank, and a screen reader says so after its name.
- `lane_headers: never` leaves the names out, each event shows whose it is again, and one day's
  all-day events share one band:

```yaml
view: grid
lanes: true
time_grid:
  lane_headers: never
```

::: details All-Day Events of Several People on One Day

- An event several people share, drawn once with
  [`filter_duplicates`](/features/filtering#filtering-duplicate-events), is one bar across their lanes where these stand side
  by side. Where someone else's lane is between them, it is drawn once on each side.
- An event of a calendar with `event_type: all_day`, which has no lane, crosses every lane, even where
  someone's calendar holds it too, and stays in view while the lanes scroll. One of a profile with
  `lane: false` crosses them unless somebody with a lane has it too.
- `allday_band_max_rows` counts the rows of each lane.

:::

In the visual editor, **Lane Headers** is on Grid's **Event Appearance** page, once **Calendar Lanes**
is on.

## 👥 One Lane for Several Calendars

A profile's calendars share its lane, so a person with two calendars gets one lane by being one
profile. `lane` on a profile puts it in another lane: another profile's `id` shares that profile's
lane, and the same name written on several profiles gives them one lane between them.

```yaml
lanes: true
config_version: 7
profiles:
  - id: anna
    name: Anna
    person: person.anna
    calendars:
      - calendar.anna
  - id: anna_work
    name: Anna Work
    avatar: mdi:briefcase
    lane: anna
    calendars:
      - calendar.anna_work
  - name: Ben
    lane: Kids
    calendars:
      - calendar.ben
  - name: Mia
    lane: Kids
    calendars:
      - calendar.mia
```

| Option            | Type            | Default      | Description                                                                                                                                                                        |
| ----------------- | --------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles → lane` | string or false | its own lane | Another profile's `id` to share its lane, a name several profiles share, `others` to start in the lane [Others](/features/lanes#a-lane-for-everybody-else), or `false` for no lane |

- Here Anna Work's events stand in Anna's lane, under Anna's avatar and name, and Ben and Mia share
  a lane headed **Kids**. Each keeps a chip of its own in the filter.
- A name one profile alone writes is that profile's lane under another name: its header shows the
  profile's avatar and the name written.
- One calendar splits into lanes, such as work and home, by sitting under two profiles, each
  keeping its own events with a filter; see
  [One Calendar in Two Profiles](/features/people#one-calendar-in-two-profiles).
- In the visual editor it is **Lane** on a profile's page, under **Calendar Filter & Lane**: **Its
  Own Lane**, **Share a Lane** with another profile, **In Others**, or **No Lane**. See
  [One Lane per Profile](/features/people#one-lane-per-profile).

## 🙋 A Lane for Everybody Else

With many profiles, not each of them needs a lane all day. Bins and school holidays, say, can share one
at the end, called **Others**, so that the people get more room.

Anyone looking at the card can choose who has a lane of their own: in the
[menu beside the date](/features/header-toolbar#choosing-how-a-layout-is-drawn), under **Lanes**, open **Separate Lanes** and uncheck somebody.
Their events and to-dos move to Others, at their time and with their avatar. Uncheck **Others** as well to
hide that lane and what is in it for as long as lanes are on; a dot on the menu's button says so. The choice
is the device's, and the same in every layout and in full size.

To have somebody start in Others on every device, write `lane: others`:

```yaml
lanes: true
config_version: 8
profiles:
  - name: Anna
    calendars:
      - calendar.anna
  - name: Ben
    calendars:
      - calendar.ben
  - name: Bins
    lane: others
    calendars:
      - calendar.bins
  - name: Holidays
    lane: others
    calendars:
      - calendar.holidays
```

- Everybody can still get a lane of their own in the menu, and so can a profile you add later.
- Others is drawn only where somebody is in it, and always last.
- If a profile's `id` is `others`, `lane: others` shares that profile's lane instead.

## 🎏 Across All Lanes

What concerns everybody needs no lane at all. With `lane: false`, a profile's events and to-dos run
across all the lanes:

```yaml
lanes: true
config_version: 8
profiles:
  - name: Anna
    calendars:
      - calendar.anna
  - name: Ben
    calendars:
      - calendar.ben
  - name: Family
    lane: false
    calendars:
      - calendar.family
    todo_lists:
      - todo.family
```

- **List and Day Cards** show them in a row over the lanes.
- **Grid** shows its events in the all-day band, one with a time after its start time. A to-do with a time
  stands at its hour, as wide as the day, or in the band where an event is in its way.
- Where [`filter_duplicates`](/features/filtering#filtering-duplicate-events) draws an event once that somebody with a
  lane has too, it stands in that lane, with both avatars.
- It has no check in the menu, since it has no lane to give.

## 🖼️ Telling Lanes Apart

Every layout names each lane in a header, in grid view under every date, and draws its events in
their accent color. Give each profile an [avatar](/features/people#name-color-avatar) and a color, and
a lane is recognized at a glance.

- A lane's header shows its profile's avatar and name. A lane several profiles share shows the
  avatar and name of the one the others name by `id`, or, for a name several profiles write, that
  name alone.
- Under a header, an event in a lane its profile holds alone leaves its avatar to the header, and
  keeps its calendar's own label, so an icon still tells Anna's work events from her own. In a
  lane several profiles share, each event keeps its avatar and label, so Ben's events there still
  read as Ben's. So does every event in grid view with `lane_headers: never`, and in an all-day band the
  lanes share.
- A profile whose calendars and lists all write `show_avatar: false` heads its lane with its first
  calendar's label instead, or its initials in a circle of its color, the same letters its chip
  shows: **SB** for Shifts & Bookings.
- In grid view, an event with no room for any of its title, such as a quarter hour in a narrow
  slice, shows its label alone, down to 10px, unless the lane's header already does. A text label too
  wide even then is cut short with "…", or left out beside a picture or an icon where not even its first letter fits. Where
  nothing fits, the block stays empty. Its title is still read out with it, and a tap opens it
  as always.
- A screen reader hears whose each event is before its title. A lane named otherwise, such as one
  several profiles share, is named with it too: in list and column view after its day, in grid view
  first. In list and column view, a lane's events on a day are also a group named by the lane.

## 📏 How Narrow a Lane May Be

`min_lane_width` is the narrowest a lane may be, in pixels. List view and grid view each have a
default of their own and read their own block's value; column view's lanes are rows, which no
width decides:

```yaml
lanes: true
list:
  min_lane_width: 120
  lanes_fallback: scroll
time_grid:
  min_lane_width: 48
```

- **List view**, `112` by default, which keeps a time range such as 12:00 - 13:30 on one line
  beside its clock: where the lanes no longer fit side by side, they scroll
  sideways under the dates, which stay where they are. A fade at the far edge says more lanes
  follow, and once you scroll, a fade beside the dates says some lie under them. Swipe to scroll
  the lanes, hold Shift with a mouse wheel, or Tab to the events area and use the arrow keys.
  Once scrolling settles at an edge, a fresh swipe past that
  edge [turns the page](/features/header-toolbar#paging-through-dates). Every new page opens at
  the first lane, however you turn to it, and so does a switch from another layout. With
  `lanes_fallback: list` the card draws the plain list instead, until it is wide enough again.
- **Grid view**, `56` by default: a day drawing lanes needs `min_lane_width` for each of them, or
  its own [`min_day_width`](/features/grid-view#fitting-narrow-cards) where that is wider. A card
  too narrow for every day shows fewer days, as grid view always does on a narrow card. At the
  default 56px, four lanes make a day 224px, and seven days need 1,655px at the default spacing,
  or 1,671px for a card that opens at that width. A lower value fits more days, down to about 48px
  with the names still beside their avatars. A card from before v8 whose grid draws lanes keeps v7's
  40px, on several days and on one.
- **One day in grid view** always shows every lane, each at least `64` wide, or the
  `min_lane_width` you set as long as they all fit.
  Lanes that don't fit wait at the side under a fade: swipe over the hours, use Shift with a mouse
  wheel, or Tab to an event in one of them. The date and the hours stay where they are. A swipe over the lanes stops at the last one; to change the day, swipe on its date or
  press ‹ or ›, and the same lanes stay in view.
- A `min_lane_width` at the top level sets list view's; grid view keeps its own 56px unless
  `time_grid:` sets another.
- In grid view, hiding someone with the calendar filter leaves fewer lanes, so more of the card's
  days fit and come back, once the filter's menu closes. In list and column view the filter never
  changes this: the other lanes widen into the hidden one's room.

::: details Edge Cases

- A list already drawing its lanes side by side keeps them until it is 16px narrower than they
  need, and one that scrolls them draws them side by side again only once it is 16px wider, so a
  card resting at the threshold settles. A grid keeps its days the same way; the lanes of one day
  start to scroll at the very width they no longer fit.
- Under `min_days_fallback: cramp`, a grid that holds more days than fit keeps each lane its
  `min_lane_width` and scrolls sideways, and Columns keeps each day `min_day_width` and scrolls,
  each row's name staying at the start.
- A column or grid card too narrow for its days falls back to list view, which draws lanes there
  if `lanes` is on for list view, and the plain list if `list: { lanes: false }`. Grid never does so
  for want of room for its lanes, only where a day without them would not fit either, or where you
  set `min_days_to_show` to more than one day.
- List and column view draw their lanes with CSS subgrid, which needs Chrome 117 or Safari 16. An
  older browser draws those two layouts without lanes.

:::

## ➕ Adding & Moving Events

With [`day_tap_action: add-event`](/features/actions#tapping-a-day-to-add-an-event), a tap in a
lane's empty part of a day, or an event drawn in a grid's slice, starts the new event in that
lane: in its first calendar that takes new events and is not hidden by the calendar filter. A lane
with none starts it in the card's first calendar, as
a tap anywhere else would, and the event popover names it either way. A tap in a lane that
[holds to-do lists and no calendar](/features/todos#in-a-profiles-lane) adds a to-do to its list
instead. In grid view, the block
drawn for a new event sits in its calendar's slice, and moves to another slice when you pick
another calendar.

Dragging an event in grid view moves it to another day or time and keeps its calendar. Dropped in
someone else's slice, it goes back to its own.

## ☑️ To-do Lists in a Lane

A [to-do list](/features/todos#in-a-profiles-lane) stands in its profile's lane, so a person's
to-dos stand beside their events. A profile of lists alone, such as the household's, has a lane of
its own after the calendars' lanes, headed by its avatar and name, so a household list can stand
beside the family without a calendar of its own.

```yaml
type: custom:calendar-card-pro
lanes: true
config_version: 7
profiles:
  - name: Anna
    calendars:
      - calendar.anna
    todo_lists:
      - todo.anna_chores
  - name: Ben
    calendars:
      - calendar.ben
  - name: Household
    avatar: mdi:home
    todo_lists:
      - todo.household
```

With `lane: false` on its profile, a list's to-dos run [across all the lanes](#across-all-lanes). A to-do's
[avatar and label](/features/todos#showing-whose-list-it-is) follow an event's there: the avatar
left to the header of a lane its profile holds alone, kept in a lane several share and in Grid. A
to-do with a date alone stays in Grid's all-day band, which the lanes share, or on one day alone in
its lane's part of it.

## 📋 Shared Events

With [`filter_duplicates`](/features/filtering#filtering-duplicate-events), an event on several
calendars is shown once in each lane that holds it, each from its own calendar, so a dinner on
Anna's and Ben's calendars is in both their lanes. Copies within one lane are shown once, as
always, and so is an all-day event in a grid's all-day band, as one bar across the lanes that hold it
where one day shows them.

Every lane option is in the [configuration reference](/reference/configuration#core-settings),
and a profile's `lane` with the [profile options](/reference/configuration#profiles).
