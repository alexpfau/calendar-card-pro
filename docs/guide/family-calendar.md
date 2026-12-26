# Family Hub

Anna, Ben and their baby son Leo are an invented family with a tablet on the kitchen wall, a family dashboard and the same card on their phones. Wherever it is, it answers one question: who is busy when over the next few days, and which plans do they share? Beside the plans it holds the family's to-do lists, each person's on their own days and the shopping list a glance away. A [variation](#today-tomorrow-by-the-hour) puts today and tomorrow on the hours, for a phone or a portrait tablet.

## 🖼️ See It

The kitchen wall in use, then three stills: the wall in Grid, the same card in Day Cards with a row per person, and the card on a phone and in a dashboard section. They show the card before version 8, when Day Cards was called Columns and had a place of its own in the switcher; now the [mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn) picks it.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/journey_family_hub_wall.mp4" poster="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/journey_family_hub_wall_poster_v7.3.jpg" width="800" height="500" loop muted playsinline controls preload="metadata" aria-label="A wall tablet with the family's week in grid view beside a panel of to-dos: a finger taps Thursday's zoo trip, whose popover shows its time, that it repeats every 4 weeks, its location, London, on a small map, and Ben's and Leo's calendars; then it draws Bike repair into Tuesday at 17:00, drags it to Wednesday at 10:00, moves it to Ben's calendar so it turns blue with his face, switches to List, with a column for each of Anna, Ben, Leo and Home and each event tinted in its owner's color, then to Columns, with a row for each, and back to Grid, pages to the next week and swipes back, searches for ducks and picks Feed the ducks on Tuesday, October 20, hides Anna's and Ben's calendars, presses Reset, and deletes Bike repair"></video><br>

Tap the zoo trip to see where it is on a map, draw an event into Tuesday afternoon, drag it to Wednesday, move it to Ben's calendar, switch to List and Day Cards, a lane for each person in both, and back, page a week ahead and swipe back, search for the ducks, hide two calendars, reset the card and delete the event. Drawing an event takes [one more option](#opening-a-day-adding-moving-on-the-wall) now.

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

`view: time_grid` is only where the card starts. Each device [remembers its own choice](/features/header-toolbar#what-each-device-remembers), so the wall stays on Grid while a phone keeps List.

<video class="clip portrait" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/journey_family_hub_phone.mp4" poster="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/journey_family_hub_phone_poster.jpg" width="430" height="1080" loop muted playsinline controls preload="metadata" aria-label="The same card on a phone, in grid view for Monday to Wednesday, with to-dos among its events: a finger switches it to List, its events tinted in each person's color, swipes to Thursday to Saturday, taps Friday's date and adds Swim lesson on Anna's calendar at 11:00, deletes it, swipes back, unchecks Ben in the filter menu so the filter button shows a dot, searches for zoo and picks the zoo trip on Thursday, October 15, and presses Reset, which brings back the grid, today and every calendar"></video><br>

On a phone: switch to List, swipe to the next three days, add a swim lesson on Friday and delete it, hide Ben's calendar, search for the zoo, and reset the card. Tapping a day to add takes the same option.

### Grid, Day Cards & List

| Lines                                                             | What they do                                                                                                                              |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `days_to_show: 7`, and `3` under `agenda → list`                  | A week from today in Grid and Day Cards, and three days in a List                                                                         |
| `lanes: true` under `agenda`                                      | [A place for each person](/features/lanes): a row in Day Cards, a column in the wall's List. `lane: Home` puts the household's own in one |
| `lanes_fallback: list`                                            | Where the columns don't fit, as on a phone, a plain List                                                                                  |
| `min_days_to_show: 3` under `day_cards`                           | Day Cards with fewer than three days become a List                                                                                        |
| `show_location: false` and `event_spacing: 2px` under `day_cards` | Low enough rows for the week to fit the wall                                                                                              |
| `mode: weeks` under `month`                                       | [The coming weeks](/features/month-view#weeks), so no row goes to weeks that are over                                                     |
| `hour_height: 36px`                                               | The hours from 07:00 to 22:00 fit an 800px high tablet without scrolling. Adjust it, or the hours, for yours                              |

Grid shows no lanes here: seven days with four people each would leave no room for a title. For fewer days, see [Today & Tomorrow by the Hour](#today-tomorrow-by-the-hour).

### What Is On Now

`now_next: true` puts what is on now and what comes next above the days, to read from across the kitchen. See [Now & Next](/features/event-content#now-next).

### The Toolbar

`legend: chips` gives each profile a button that says whose color is whose, and hides that profile on this device. `reset: true` adds a button that puts everything back, for whoever comes next. See [Header Toolbar](/features/header-toolbar).

### Opening a Day, Adding & Moving on the Wall

A press on a date [opens that day](/features/actions#opening-a-day) large inside the card, and **← Grid** brings the week back.
**Add** in the toolbar starts an event on the day shown. To add by pressing the wall itself, write this too:

```yaml
day_tap_action:
  action: add-event
```

A press on an empty hour then adds an event or a to-do there, and a hold and a drag say how long it takes. A date still opens
the day. An event in a calendar that [allows it](/features/actions#what-each-integration-allows) can be dragged to another time.

## 🗂️ Calendars & Event Blocks

| Calendar                | Holds                                                       | Blocks |
| ----------------------- | ----------------------------------------------------------- | ------ |
| `calendar.anna`         | Anna's own plans                                            | 1      |
| `calendar.ben`          | Ben's own plans                                             | 1      |
| `calendar.leo`          | Leo's daycare and classes                                   | 1      |
| `calendar.family`       | what belongs to nobody in particular, a visit or a birthday | 1      |
| `calendar.trash_pickup` | the recycling and trash collection days                     | 1      |

Each means one thing, so nothing is filtered. A plan that two or three share is in each of their calendars. For a calendar that mixes several kinds of event, see the [Hallway Agenda](/guide/one-calendar-many-purposes#calendars-event-blocks).

## ☑️ To-do Lists

| List             | Holds                            | Where it shows                           |
| ---------------- | -------------------------------- | ---------------------------------------- |
| `todo.anna`      | what Anna has to do              | Anna's days and lane, the sidebar, To-do |
| `todo.ben`       | what Ben has to do               | Ben's days and lane, the sidebar, To-do  |
| `todo.household` | the chores that belong to no one | the Home lane, the sidebar, To-do        |
| `todo.shopping`  | what to buy, with no dates       | the sidebar and To-do alone              |

On the wall the [sidebar](/features/todos#the-sidebar) stands beside the calendar. To give the calendar the whole width, add `sidebar: closed` under `todos:`, and it waits for its button. A chore can be [given to somebody](/features/todos#assignees-priority), or to both.

## 🧩 How It Works

### A Face for Every Profile

`person: person.anna` takes Anna's name and picture from Home Assistant, and puts her face before her events and to-dos. Without a picture it is her initial. The family's and the trash calendar have `show_avatar: false`, so they need an emoji in their titles instead: _🗑️ Recycling collection_.

### Gold Means the Whole Family

Family lunch is in three calendars. [`filter_duplicates: true`](/features/filtering#filtering-duplicate-events) draws it once, with every face, and `duplicate_accent_color` in the family's gold. The copies must have the same title, time and place. With lanes, a shared plan stands in each person's lane instead.

### A Birthday That Counts Itself

Grandma's birthday has `YEAR=1956` in its description, so the card says _🎂 Grandma's birthday (70)_, and 71 next year. See [Birthday Ages & Anniversary Counts](/features/event-content#birthday-ages-anniversary-counts).

### The All-Day Band

In Grid, all-day events stand over the hours, and one of several days is a single banner. So is a [trip with times](/features/grid-view#long-timed-events-as-banners) that lasts a full day or longer.

### Sized for a Wall Tablet

The wall is 1280 × 800 pixels. A [panel view](https://www.home-assistant.io/dashboards/panel/) gives the card the whole screen, and the [kiosk-mode](https://github.com/NemesisRE/kiosk-mode) plugin from HACS hides Home Assistant's own bars.

## 🔒 Shared-Screen Safety

- **Go back by itself.** After five minutes without a touch, the wall shows this week again, with everybody on it. Give the tablet a login of its own, and name it, so that the family's phones stay as they are:

  ```yaml
  idle_return:
    minutes: 5
    devices:
      - condition: user
        users:
          - 8a1c3f2e9b0d4c6a
  ```

  See [Returning to the Start by Itself](/features/header-toolbar#returning-to-the-start-by-itself).

- **Nothing changed by accident.** `allow_event_edit: false` and `allow_event_delete: false` for events, and `allow_edit: false` and `allow_delete: false` under `todos:` for to-dos, which can still be checked off.
- **Nothing added.** Add `add_event: false` under `toolbar:`.

## 🔀 Variations

### A Fixed Week on a Dedicated Wall

A tablet that only ever shows the week can have Monday to Sunday and no toolbar. Give it a card of its own, since `start_date` counts for every layout.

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

Today stands out in green, past dates are faded, and `min_days_to_show: 7` never shows less than the week. See [Today & Past Days](/features/layout-appearance#today-past-days).

### Today & Tomorrow by the Hour

For a phone or an upright kitchen tablet: where are we in the day, and what is still to come?

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_today_and_tomorrow.png" alt="One two-day grid card at three widths, on a phone, in a dashboard section and on a portrait tablet: today and tomorrow from 07:00 to 21:00 as colored blocks with faces, the daycare closure above a count of overdue to-dos in the all-day strip, with a to-do beside it, one ringed to-do among the hours, the hour's temperature on events with room for it, and the forecast above each column"><br>

A phone, a dashboard section and an 800px portrait tablet, with a bar filling on the event under way.

Change or add these lines on the card above, replace its `toolbar:` and `time_grid:` blocks with these, add the `views:` and `todos:` blocks, and delete its `agenda:` and `month:` blocks:

```yaml
title: Today & Tomorrow
views: [agenda, time_grid, month, year] # and To-do full size alone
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

The hours are tall enough to read across a kitchen, and the button for full size opens the whole week. On the tablet, `lanes: true` under `time_grid:` gives each person a part of both days. To keep a visitor from adding events at full size, set `action: none` for the `day_tap_action` under `overlay:`.

### A Private Work Calendar

Ben's work can be on the wall too, so the family sees when he is out but not what the meeting is:

```yaml
profiles:
  # anna, ben and leo as above
  - id: work
    color: '#90a4ae'
    lane: ben # beside his own plans
    avatar: person.ben
    calendars:
      - entity: calendar.work
        name: Work
        private: true
        replace_with: Work # in place of Private
  # family, trash_pickup and the lists as above
```

[`private: true`](/features/core-settings#keeping-a-calendar-private) keeps the title, the place and the description off the card, in an event's details too. To show some of them by name, see [Busy & Nothing Else](/guide/one-calendar-many-purposes#busy-nothing-else).

## 📚 Next Steps

- [Hallway Agenda](/guide/one-calendar-many-purposes) — the same family on a short hallway list
- [Small Card, Big Picture](/guide/small-card-big-picture) — the same family in a dashboard column, opening full size
- [Chores & Shopping](/guide/chores-and-shopping) — the same lists on a card of their own
- [Header Toolbar](/features/header-toolbar), [To-dos](/features/todos) and [Grid](/features/grid-view) — every option of what is above
