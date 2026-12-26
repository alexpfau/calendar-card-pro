# Family Hub

Anna, Ben and their baby son Leo are an invented family with a tablet on the kitchen wall, a family dashboard and the same card on their phones. Wherever it is, it answers one question: who is busy when over the next few days, and which plans do they share? Beside the plans it holds the family's to-do lists, each person's on their own days and the shopping list a glance away. A [variation](#today-tomorrow-by-the-hour) puts today and tomorrow on the hours, for a phone or a portrait tablet.

## 🖼️ See It

The kitchen wall in use, then three stills: the wall in Grid, the same card in Day Cards with a row per person, and the card on a phone and in a dashboard section. They show the card before version 8, when Day Cards was called Columns and had a place of its own in the switcher; now the [mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn) picks it.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/journey_family_hub_wall.mp4" poster="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/journey_family_hub_wall_poster_v7.3.jpg" width="800" height="500" loop muted playsinline controls preload="metadata" aria-label="A wall tablet with the family's week in grid view beside a panel of to-dos: a finger taps Thursday's zoo trip, whose popover shows its time, that it repeats every 4 weeks, its location, London, on a small map, and Ben's and Leo's calendars; then it draws Bike repair into Tuesday at 17:00, drags it to Wednesday at 10:00, moves it to Ben's calendar so it turns blue with his face, switches to List, with a column for each of Anna, Ben, Leo and Home and each event tinted in its owner's color, then to Columns, with a row for each, and back to Grid, pages to the next week and swipes back, searches for ducks and picks Feed the ducks on Tuesday, October 20, hides Anna's and Ben's calendars, presses Reset, and deletes Bike repair"></video><br>

Tap the zoo trip to see where it is on a map, draw an event into Tuesday afternoon, drag it to Wednesday, move it to Ben's calendar, switch to List and Day Cards, a lane for each person in both, and back, page a week ahead and swipe back, search for the ducks, hide two calendars, reset the card and delete the event. Drawing an event now takes [one more option](#opening-a-day-adding-moving-on-the-wall).

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_family_hub.png" alt="A wall tablet showing the family's week in grid view beside a to-do panel: the panel's Today and Lists tabs list Anna's, Ben's, the household's and the shopping to-dos with their due dates, three of them overdue in orange; the toolbar holds a layout switcher with List, Columns, Grid, Month and To-dos and a chip each for Anna, Ben, Leo, the family, the trash pickup and the household; each person's events are in their own color with their face in front of the title, shared plans in gold, to-dos as ringed pills in the all-day strip and among the hours, an overdue badge on today's date, and a forecast in each date header"><br>

The wall in Grid. Anna is pink, Ben is blue and Leo is green, each face in front of its events, and anything on more than one of their calendars is gold.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_family_hub_lanes.png" alt="The same wall tablet switched to Columns beside the same to-do panel: a row for each of Anna, Ben, Leo and Home across Monday to Friday, with their faces beside their names in the start column, ruled apart by light lines under a band of dates, with events as tinted boxes and to-dos as ringed rows in their person's row, one of them checked off, and an overdue badge on today's date"><br>

In Day Cards, one of Agenda's modes: a row per person across the week, the household's own plans in the Home row, the morning's finished events faded, and Reset ready to undo the switch.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_family_hub_screens.png" alt="The same card twice more, each with its to-do rings and overdue badge: on a phone switched to List, showing three days of events tinted in each person's color, with the layout switcher folded into an icon dropdown showing a list icon, and in a dashboard section in Grid, showing three days with to-dos among the all-day events and the layout switcher as icon buttons"><br>

A phone switched to List, and a dashboard section where Grid shows three days and the chips fold into the filter button.

::: tip A Video Review in German
Smart-Live's video review of v5, in German, shows grid view on a family calendar: [Calendar Card Pro 5: Endlich ZEITRASTER für deinen Familienkalender in Home Assistant](https://youtu.be/ptXdis8WHXo)
:::

## 📋 Copy the Card

Replace the `calendar.*` ids with your own calendars, each `person.*` with someone from **Settings → People**, `weather.home` with your weather entity, and each `todo.*` with a to-do list of your own. Each profile holds a person's calendar and lists, or a part of the household's; [A Face for Every Profile](#a-face-for-every-profile) says what each one's avatar draws.

```yaml
type: custom:calendar-card-pro
config_version: 8
title: Family
view: time_grid
days_to_show: 7
event_gap: 4px
filter_duplicates: true
duplicate_accent_color: '#ffb74d'
weather_entity: weather.home
toolbar:
  show: true
  legend: chips
  reset: true
now_next: true
agenda:
  lanes: true
  lanes_fallback: list
  event_background_opacity: 15
  weather:
    position: date
  list:
    days_to_show: 3
  day_cards:
    min_days_to_show: 3
    show_past_events: true
    past_event_opacity: 40
    show_location: false
    event_spacing: 2px
time_grid:
  start_time: '07:00'
  end_time: '22:00'
  hour_height: 36px
  weather:
    position: date
month:
  mode: weeks
profiles:
  - id: anna
    color: '#ff6c92'
    person: person.anna
    calendars:
      - entity: calendar.anna
        name: Anna
    todo_lists:
      - todo.anna
  - id: ben
    color: '#03a9f4'
    person: person.ben
    calendars:
      - entity: calendar.ben
        name: Ben
    todo_lists:
      - todo.ben
  - id: leo
    color: '#66bb6a'
    person: person.leo
    calendars:
      - entity: calendar.leo
        name: Leo
  - id: family
    color: '#ffb74d'
    lane: Home
    calendars:
      - entity: calendar.family
        show_avatar: false
        name: Family
  - id: trash_pickup
    color: '#b388ff'
    lane: Home
    calendars:
      - entity: calendar.trash_pickup
        show_avatar: false
        name: Trash pickup
  - id: household
    lane: Home
    avatar: mdi:home
    todo_lists:
      - entity: todo.household
        name: Household
        label: mdi:home
        show_avatar: false
  - id: shopping
    lane: false
    show_in_legend: false
    avatar: mdi:cart
    todo_lists:
      - entity: todo.shopping
        name: Shopping
        label: mdi:cart
        show_avatar: false
        show_in_calendar: false
```

::: tip Build It in the Editor
[Quick Setup](/features/editor#quick-setup) in the visual editor builds this card on your own calendars: its layout, its look and its colors, in order. The people above are this family's: link each profile to someone of your own with **Home Assistant Person** on its page, or give it a **Name** and **Avatar**. Each profile gets a lane of its own; **Lane** with **Share a Lane** puts a profile in another's, headed by that profile. A lane named by text, as Home is here, is written in YAML. Quick Setup adds no to-do lists: add yours to a profile with **Add a calendar or list** on its page.
:::

## 🧭 Across Different Screens

`view: time_grid` is only where the card starts. The toolbar's switcher offers Agenda, Grid, Month, Year and To-dos, and [each device remembers its own choice](/features/header-toolbar#what-each-device-remembers), so the wall stays on Grid while a phone keeps List.

<video class="clip portrait" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/journey_family_hub_phone.mp4" poster="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/journey_family_hub_phone_poster.jpg" width="430" height="1080" loop muted playsinline controls preload="metadata" aria-label="The same card on a phone, in grid view for Monday to Wednesday, with to-dos among its events: a finger switches it to List, its events tinted in each person's color, swipes to Thursday to Saturday, taps Friday's date and adds Swim lesson on Anna's calendar at 11:00, deletes it, swipes back, unchecks Ben in the filter menu so the filter button shows a dot, searches for zoo and picks the zoo trip on Thursday, October 15, and presses Reset, which brings back the grid, today and every calendar"></video><br>

On a phone: switch to List, swipe to the next three days, tap Friday to add a swim lesson and delete it, swipe back, hide Ben's calendar in the filter menu, search for the zoo, pick Thursday, October 15, and reset the card. Tapping a day to add now takes [one more option](#opening-a-day-adding-moving-on-the-wall); as it is, the date opens the day.

The [mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn) picks how a layout is drawn, such as List, Summary or Day Cards for Agenda. Grid answers when things happen, Day Cards and the wall's List whose plans they are, Month the weeks ahead, Year the holidays and trips, and To-dos what is left to do. See [Switching Between Layouts](/features/header-toolbar#switching-between-layouts).

On Home Assistant 2026.5 or later, every screen shows a change as soon as Home Assistant knows of it: an event added on a phone to a Local Calendar is on the wall a few seconds later, and one added to a Google calendar at its next sync. See [Live Updates](/features/performance#live-updates).

### Grid, Day Cards & List

`days_to_show: 7` is the week Grid and Day Cards show, and `days_to_show: 3` under `agenda → list` gives a phone's List today and the next two days, as it does the wall's. Grid sheds days one at a time as the card narrows, always keeping today. See [Showing a Different Number of Days in Each Layout](/features/layouts#showing-a-different-number-of-days-in-each-layout) and [Fitting Narrow Cards](/features/grid-view#fitting-narrow-cards).

What stands right under `agenda:` is for each of its modes, and what stands under `list:` or `day_cards:` for that one alone. So one [`lanes: true`](/features/lanes) gives each person a place of their own in both: a row across the week in Day Cards, and a column beside the dates in the wall's List. `lane: Home` on the Family, Trash pickup and Household profiles puts the household's own plans and chores in one lane, named Home. Where List's four lanes do not fit, as on a phone, `lanes_fallback: list` draws the plain list instead. Grid keeps its days whole, since a slice per person in seven days leaves no room for a title. See [One Lane per Profile](/features/people#one-lane-per-profile).

`event_background_opacity: 15` tints each event in its calendar's color, as Grid does. In Day Cards, `show_past_events: true` keeps today's finished events and `past_event_opacity: 40` fades them. `show_location: false` and `event_spacing: 2px`, a little less padding in each event, keep the week inside the wall's 800px; a tap still shows where an event is. `min_days_to_show: 3` keeps at least three days in Day Cards on a narrower screen, and where three do not fit, the card turns into a list. See [Showing Fewer Columns Instead](/features/column-view#showing-fewer-columns-on-narrow-cards).

`event_gap: 4px` gives each event its own rounded box in List, in Day Cards and in Month's lists. In Month, `mode: weeks` shows the four weeks from this one on, so the wall never spends half the month on weeks already gone. See [The Coming Weeks](/features/month-view#the-coming-weeks).

### What Is On Now

`now_next: true` puts one or two lines above the days, large enough to read from across the kitchen: what is on now and until when, and what comes next. They stand in Agenda and in Grid, on a phone too. See [Now & Next](/features/event-content#now-next).

### The Toolbar

With `show: true`, `toolbar` adds two rows of controls:

- **The sidebar button** shows or hides the to-do sidebar on this device. A phone has no room for the sidebar, so it shows no button. See [The Sidebar](/features/todos#the-sidebar).
- **Add** opens the add form for an event or a to-do. A new event starts on the first calendar that accepts new events and is not hidden on this device, Anna's here, and a new to-do on the first shown list that keeps dates; either can be changed in the form. See [Add Event Button](/features/actions#add-event-button) and [Adding Events & To-dos](/features/todos#adding-events-to-dos).
- **Refresh** loads the events now, and **Search** finds an event a year back or ahead and turns the card to its day. See [Searching the Card](/features/header-toolbar#searching-the-card).
- **The month**, under the title _Family_, opens a date picker. The arrows beside it, or a swipe, page by the days on screen, and the house returns to today. See [Paging Through Dates](/features/header-toolbar#paging-through-dates).
- **The chips** from `legend: chips`, one per profile, are the key to the colors, and each hides its profile's calendars and lists on this device. Each leads with its profile's avatar and name, which a profile linked by `person` takes from Home Assistant. Anna's and Ben's chips stand for their to-dos too, and Household's has a small ring. Shopping has none: its list is on no day, so [`show_in_legend: false`](/features/header-toolbar#leaving-a-calendar-out-of-the-filter) leaves it out of the filter, and the sidebar keeps it in view. Where the chips do not fit, as on a phone, they fold into the filter button, whose menu also offers **Only** to show one profile's plans and to-dos alone. See [Showing & Hiding Calendars](/features/header-toolbar#showing-hiding-calendars) and [Showing One Profile With Only](/features/header-toolbar#showing-one-profile-with-only).
- **Reset**, which `reset: true` turns on for a shared wall, appears once someone on this device has paged away, switched layouts or hidden a profile, and one press puts it all back. See [Resetting the Card](/features/header-toolbar#resetting-the-card).

### Opening a Day, Adding & Moving on the Wall

A tap on a day's date [opens that day](/features/actions#opening-a-day) large inside the card, hour by hour, and **← Grid** brings the week back. A wide month opens a day from its empty part too. **Add** in the toolbar is the way to a new event, and while a day is open it starts on that day. Every card opens its days this way, so the YAML has no line for it.

To add by tapping the wall itself, set `day_tap_action` to `add-event`: tap an empty hour, or hold it and drag down to where the plan ends, and the popover opens beside it for a title. The date still opens the day. See [Tapping a Day to Add an Event](/features/actions#tapping-a-day-to-add-an-event).

An event on a calendar that [allows changing events](/features/actions#what-each-integration-allows), such as a Local Calendar, moves in the grid by a drag: hold it for half a second on a touch screen, then drag it to another time or day. See [Moving Events by Drag](/features/grid-view#moving-events-by-drag).

## 🗂️ Calendars & Event Blocks

Five calendars go in, and each is listed once:

| Calendar                | Holds                                                       | Blocks |
| ----------------------- | ----------------------------------------------------------- | ------ |
| `calendar.anna`         | Anna's own plans                                            | 1      |
| `calendar.ben`          | Ben's own plans                                             | 1      |
| `calendar.leo`          | Leo's daycare and classes                                   | 1      |
| `calendar.family`       | what belongs to nobody in particular, a visit or a birthday | 1      |
| `calendar.trash_pickup` | the recycling and trash collection days                     | 1      |

Nothing is filtered, because each calendar means one thing. A plan two or three of them share sits on each of their calendars, which is what lets the card draw it once with every face on it. A calendar that mixes several kinds of event can still feed the card, split into blocks as the [Hallway Agenda](/guide/one-calendar-many-purposes#calendars-event-blocks) splits its own.

## ☑️ To-do Lists

Four lists go in, one per person and two for the household:

| List             | Holds                            | Where it shows                            |
| ---------------- | -------------------------------- | ----------------------------------------- |
| `todo.anna`      | what Anna has to do              | Anna's days and lane, the sidebar, To-dos |
| `todo.ben`       | what Ben has to do               | Ben's days and lane, the sidebar, To-dos  |
| `todo.household` | the chores that belong to no one | the Home lane, the sidebar, To-dos        |
| `todo.shopping`  | what to buy, with no dates       | the sidebar and To-dos only               |

Anna's and Ben's lists sit under their profiles, beside their calendars, so each takes its profile's avatar, color, lane and chip: in Day Cards and the wall's List _Call the garage_ stands in Anna's lane beside her dentist visit, and elsewhere her face is on the row itself. The household's list has a profile of its own in the Home lane, and `show_in_calendar: false` keeps the shopping list off the days, since milk has no date worth showing there. See [A Profile's Lists](/features/people#a-profiles-lists).

A to-do with a due date stands on its day in every layout: Grid puts one with a time at its minute and one with a date alone in the all-day band. An overdue one's title shows in the overdue color, and today counts them, such as **⊙ 2**. In List and Day Cards a tap on a to-do's circle checks it off, with 3 seconds to take it back; on the wall, a tap on a to-do in Grid or Month opens its details, where the ring beside its title checks it off. See [On Calendar Days](/features/todos#on-calendar-days) and [Checking Off & Editing](/features/todos#checking-off-editing).

A to-do's details offer **Assigned to**, one profile or several, and their faces join the row: a household chore for Anna and Ben both carries both faces, and checking it off checks it off for both. See [Assigning To-dos](/features/people#assigning-to-dos).

On the wall the [sidebar](/features/todos#the-sidebar) docks beside the calendar: **Today** with what is overdue, due today and coming up, and **Lists** with every list's next to-dos, the shopping list among them. On the 1280px wall, Grid keeps its whole week beside it and Day Cards five of its seven days. To keep the week whole, add `sidebar: closed` under a `todos:` block, and the sidebar waits for its button. **To-dos** in the switcher gives the lists the whole card. See [The To-dos View](/features/todos#the-to-dos-view).

## 🧩 How It Works

### A Face for Every Profile

`person: person.anna` links Anna's profile to her in Home Assistant, so her picture leads her events, her to-dos and her chip, drawn round, and her chip reads her name. A new photo in Home Assistant reaches the wall by itself, and a person with no picture shows her initials on a disc in her profile's color. Each calendar keeps its own `name`, which the event's details and the add form's calendar picker show, so a calendar its integration named after an account still reads _Anna_. See [Name, Color & Avatar](/features/people#name-color-avatar).

The Family and Trash pickup calendars and the two household lists carry `show_avatar: false`, so their rows draw no avatar, while their chips keep their profile's.

### Gold Means the Whole Family

Family lunch is on Anna's, Ben's and Leo's calendars at once. [`filter_duplicates: true`](/features/filtering#filtering-duplicate-events) draws it once instead of three times, with the avatar of every profile it came from, in the order the profiles are listed. Copies count as one plan only when their title, start, end and location all match, as they do when the same event is added to each calendar. On the wall, check Anna's and Ben's calendars both in the add form's **Calendar**, and the plan goes on each of them and is drawn once; see [Adding to Several Calendars](/features/actions#adding-to-several-calendars).

[`duplicate_accent_color`](/features/filtering#labeling-coloring-shared-events) colors those merged plans in the Family calendar's gold, so a plan on more than one person's calendar reads as a family plan, wherever it lives: the zoo trip on Ben's and Leo's calendars is gold, though nobody filed it anywhere special. The [Hallway Agenda](/guide/one-calendar-many-purposes#shared-plans-in-the-hallway-agenda) uses the same gold.

That holds in Grid and in a phone's List. In Day Cards and the wall's List, where each person has a lane, a shared plan stands in each of their lanes in that person's color instead. See [Shared Events](/features/lanes#shared-events).

### A Birthday That Counts Itself

Grandma's birthday is a yearly all-day event on the Family calendar, called _🎂 Grandma's birthday_, with `YEAR=1956` in its description. The card adds her age to the title, so the 2026 banner reads _🎂 Grandma's birthday (70)_ and the 2027 one says 71, with nothing to edit, even in the grid. See [Birthday Ages & Anniversary Counts](/features/event-content#birthday-ages-anniversary-counts).

### The All-Day Band

In Grid, all-day events get a band between the dates and the hours, and an event that runs for several days is one banner across them, like daycare closing for two days. A trip entered with times goes there too once it lasts a full day or longer, such as Ben flying out on Tuesday at 08:00 and back on Thursday at 18:00. See [All-Day Events](/features/grid-view#all-day-events) and [Long Timed Events as Banners](/features/grid-view#long-timed-events-as-banners).

A banner shows its profile's avatar as a timed block does. The Family and Trash pickup calendars draw none, so the emoji in _🗑️ Recycling collection_ and _🏫 Daycare closed_ are written into the titles in the calendars themselves, doing the job a face does on the others.

The [Hallway Agenda](/guide/one-calendar-many-purposes#a-reminder-that-retires-itself) retires the trash pickup at 11:00 with `allday_expires_at`. That option acts only where past events are hidden, and Grid and Day Cards here keep them.

### The Next Seven Days on an Hour Axis

`view: time_grid` gives each day a column and puts every timed event at the time it starts, as tall as it is long. With no `start_date`, the seven days start today and move on at midnight; a wall that shows Monday to Sunday is the [first variation](#a-fixed-week-on-a-dedicated-wall). Grid keeps today's finished events on screen, and a green pill on the hour axis gives the current time. `weather_entity` with `position: date` under `agenda:` and `time_grid:` puts each day's forecast in its date header; Month shows none. See [Grid View](/features/grid-view) and [Weather in the Grid Layout](/features/weather#weather-in-the-grid-layout).

The axis runs from 07:00 to 22:00, the hours a family is awake. See [Choosing the Hours the Card Shows](/features/grid-view#choosing-the-hours-the-card-shows).

### Sized for a Wall Tablet

The wall is a 1280 × 800 tablet. A [panel view](https://www.home-assistant.io/dashboards/panel/) gives the card the whole screen, and the [kiosk-mode](https://github.com/NemesisRE/kiosk-mode) plugin from HACS, a separate project, hides Home Assistant's header and sidebar when the address ends in `?kiosk`.

`hour_height: 36px` over the fifteen hours makes the axis 540px tall, which leaves room for the toolbar, the dates and the all-day band on an 800px screen, so the week needs no scrolling. On another screen, adjust `hour_height` or the hours. See [How Tall an Hour Is](/features/grid-view#how-tall-an-hour-is).

## 🔒 Shared-Screen Safety

A tap opens an event in the card's popover, with its description, its location and how it repeats. Where the calendar's [integration allows it](/features/actions#what-each-integration-allows), the event can also be changed right there, and **Delete** removes it: a Local Calendar allows both, a Google calendar only Delete. A shared plan names each calendar it is on, and a press on one opens that calendar's own copy, to change or delete there. To keep editing off a screen everyone walks past, add `allow_event_edit: false` and `allow_event_delete: false` to the card. To keep new events off it too, set `add_event: false` under `toolbar`; on a card that opens full size, as the [two-day variation](#today-tomorrow-by-the-hour) does, also set `action: none` for the `day_tap_action` under `overlay:`, since full size adds an event on a tap on a free hour unless told otherwise. See [Tapping an Event](/features/actions#tapping-an-event).

To-dos have a lock of their own: `allow_edit: false` and `allow_delete: false` under `todos` keep everyone from renaming or deleting them by accident, while checking off and adding still work. See [Locking a Wall Tablet](/features/todos#locking-a-wall-tablet).

## 🔀 Variations

### A Fixed Week on a Dedicated Wall

A tablet that only ever shows the week can drop the toolbar and hold the calendar week, Monday to Sunday. Give it a card of its own: `start_date` is shared by every layout, so on the card above `start_of_week` would make a phone's List show Monday to Wednesday, even on a Friday.

Add these lines to the card, replace its `time_grid:` block with this one, and delete its `toolbar:` and `agenda:` blocks:

```yaml
start_date: start_of_week
first_day_of_week: monday
today_weekday_color: '#34d399'
today_day_color: '#34d399'
today_month_color: '#34d399'
past_date_opacity: 50
time_grid:
  start_time: '07:00'
  end_time: '22:00'
  past_event_opacity: 100
  hour_height: 40px
  event_font_size: 13px
  today_background_color: 'color-mix(in srgb, #34d399 12%, transparent)'
  days:
    min_days_to_show: 7
```

`start_date: start_of_week` holds the current week, and `first_day_of_week: monday` starts it on Monday rather than wherever Home Assistant does. `past_event_opacity: 100` keeps the week's finished events at full strength, and `min_days_to_show: 7` never shows fewer than seven days, turning the card into a list where they do not fit. Without the toolbar there is room for 40px hours and 13px type. The `today_*` colors paint today's date in emerald, `today_background_color` tints today's column in the same green, which finds it from across the room, and `past_date_opacity: 50` fades the dates already behind it. See [A Full Week Without Dimming](/features/grid-view#a-full-week-without-dimming), [Shading Today](/features/grid-view#shading-today) and [Today & Past Days](/features/layout-appearance#today-past-days).

### Today & Tomorrow by the Hour

A phone or a portrait kitchen tablet can answer the breakfast question instead: where are we in the day, and what is still to come? Give it a card of its own on the same profiles, with today and tomorrow on an hour axis tall enough to read across a kitchen.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_today_and_tomorrow.png" alt="One two-day grid card at three widths, on a phone, in a dashboard section and on a portrait tablet: today and tomorrow from 07:00 to 21:00 as colored blocks with faces, the daycare closure above a count of overdue to-dos in the all-day strip, with a to-do beside it, one ringed to-do among the hours, the hour's temperature on events with room for it, and the forecast above each column"><br>

A phone, a dashboard section and an 800px portrait tablet, with a bar filling on the event under way.

Change or add these lines on the card above, replace its `toolbar:` and `time_grid:` blocks with these, add the `views:` and `todos:` blocks, and delete its `agenda:` and `month:` blocks:

```yaml
title: Today & Tomorrow
views: [agenda, time_grid, month, year] # and To-dos full size alone
days_to_show: 2
show_progress_bar: true
toolbar:
  show: true
  view_switcher: false
  legend: false
  overlay: true
todos:
  sidebar: closed
  show_completed: false
time_grid:
  start_time: '07:00'
  end_time: '21:00'
  hour_height: 56px
  slot_minutes: 30
  event_font_size: 13px
  weather:
    position: both
    event:
      show_conditions: false
```

- **Two days on the hours.** `hour_height: 56px` and `event_font_size: 13px` read across a kitchen, `slot_minutes: 30` rules every half hour, and `show_progress_bar` fills a bar on the event under way. `start_time` and `end_time` are hard bounds: an event wholly outside them is not drawn.
- **The forecast twice.** `position: both` puts the day's forecast over each column and the hour's temperature in each timed event with room for it; `show_conditions: false` leaves the icon to the header.
- **A lean toolbar.** No layout switch and no filter, and Open Full Size for the whole week, where the layout switcher is back.
- **To-dos among the hours.** Each person's dated to-dos stand at their time with their face, while `sidebar: closed`, and `views:` without `todos`, give the two days the card's whole width, and `show_completed: false` takes a checked to-do off its day.
- **A slice per person.** On the tablet, `lanes: true` in the `time_grid:` block gives each profile a slice of both days, so whose plan is whose reads straight down the hours. A slice is narrow, so keep it off a phone. See [A Slice per Lane in Grid View](/features/lanes#a-slice-per-lane-in-grid-view).

### A Private Work Calendar

Ben's work calendar can go on the wall too, so the family sees when he is out but not what the meeting is:

```yaml
profiles:
  # anna, ben and leo as above
  - id: work
    color: '#90a4ae'
    lane: ben # in Ben's row and column, beside his own plans
    avatar: person.ben
    calendars:
      - entity: calendar.work
        name: Work
        private: true # when Ben is at work, not what the meeting is or where
        replace_with: Work # and Work in place of Private
  # family, trash_pickup and the lists as above
```

[`private: true`](/features/core-settings#keeping-a-calendar-private) keeps everything a work event says off the wall and the phones: its title, its location and its description, on the card and in the [event popover](/features/actions#event-details), where each reads Private behind a lock and nobody can edit or delete the event. Its time stays, and Ben's face says whose it is. [`replace_with: Work`](/features/filtering#hiding-what-an-event-is-about) puts _Work_ in place of Private in the title. `lane: ben`, his profile's `id`, puts the work calendar in Ben's row in Day Cards and his column in the wall's List, beside his own plans; see [One Lane per Profile](/features/people#one-lane-per-profile).

To let some work events keep their real title, such as a late finish the family plans around, split the calendar into two blocks on a marker, as the Hallway Agenda's [Busy & Nothing Else](/guide/one-calendar-many-purposes#busy-nothing-else) does.

## 📚 Next Steps

- [Hallway Agenda](/guide/one-calendar-many-purposes) — the same family on a short hallway list
- [Small Card, Big Picture](/guide/small-card-big-picture) — the same family in a dashboard column, opening full size on the weeks ahead
- [Header Toolbar](/features/header-toolbar) — the switcher, the chips, paging and Reset in full
- [To-dos](/features/todos) — the lists on the days, the sidebar and the To-dos view in full
- [Chores & Shopping](/guide/chores-and-shopping) — the same lists on a card of their own
- [Grid View](/features/grid-view) — every grid option, from the hours to overlapping events
- [Day Cards](/features/column-view) — what Day Cards overrides, and how it falls back on narrow screens
- [Actions](/features/actions) — the event popover, editing, deleting and the add button
- [Configuration Reference](/reference/configuration) — the complete option table
