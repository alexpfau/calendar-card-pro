# Header Toolbar

The toolbar gives everyone at the dashboard the card's controls: turn the pages, change the layout, hide a calendar,
search, or add an event. None of it needs the card to be edited.

## 🧰 Turning the Toolbar On

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_family_hub_screens.png" alt="One card with its toolbar at two widths: a phone in List with the layout switcher folded into an icon dropdown showing a list icon, and a dashboard section in Grid with the layouts as icon buttons, both with ringed to-dos among the events"><br>

```yaml
type: custom:calendar-card-pro
config_version: 8
title: Family
profiles:
  - name: Anna
    calendars:
      - calendar.anna
  - name: Ben
    calendars:
      - calendar.ben
toolbar:
  show: true
```

That one line brings nearly every control. Each has a line of its own to turn it on or off:

| Control                                                  | Option          | Default                          |
| -------------------------------------------------------- | --------------- | -------------------------------- |
| [Arrows, date picker and swiping](#paging-through-dates) | `navigation`    | On                               |
| [Layout switcher](#switching-between-layouts)            | `view_switcher` | On                               |
| [Mode button](#choosing-how-a-layout-is-drawn)           | `mode_button`   | `auto`, with the layout switcher |
| [Calendar filter](#showing-hiding-calendars)             | `legend`        | `menu`                           |
| [Add button](/features/actions#add-event-button)         | `add_event`     | On                               |
| [Search](#searching-the-card)                            | `search`        | On                               |
| [Refresh](#refreshing-the-events)                        | `refresh`       | On                               |
| [To-do sidebar](/features/todos#the-sidebar)             | `todos`         | On, with to-do lists             |
| [Reset](#resetting-the-card)                             | `reset`         | Off                              |
| [Open full size](#opening-the-card-full-size)            | `overlay`       | Off                              |
| [Your own buttons](#your-own-buttons)                    | `buttons`       | None                             |

```yaml
toolbar:
  show: true
  refresh: false
  reset: true
```

The month is then the card's headline, with the title small above it, and `title_font_size` and `title_color` style the
month. On a narrow card, words become icons, and then your own buttons, the add button and the layouts fold into menus.

In the visual editor the controls are on **Card & Header**, under **Toolbar**. In its preview you can try the layouts. On a
dashboard you are editing, the controls do nothing.

## 📆 Paging Through Dates

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_swipe.mp4#t=0.001" width="390" height="685" loop muted playsinline controls preload="auto" aria-label="A two-day list card on a phone: two swipes to the left page forward to Wednesday and then Friday, and two swipes to the right page back to Monday"></video><br>

- **The arrows,** or a swipe across the days, turn a page: as many days as the card shows, or a month in Month and its weeks in Weeks.
  Where the days [slide in Grid](/features/grid-view#choosing-the-hours-the-card-shows), a swipe goes as far as you take it.
  Where the days are higher than the card, they show the rest of the page before the next one, so no day is passed over.
- **The house** between them leads back to the days the card opens with.
- **The month's name,** or the day's in Grid's Day, opens a calendar to pick any day.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_date_picker.png" alt="A wide grid with its month pressed: a panel titled Choose a date hangs from October 2026, with arrows either side of the month and the year, the weeks of October from Monday with today, the 21st, filled, the weekend shaded, and Today and Cancel at its foot"><br>

`navigation: false` takes all three away, and search with them, except on a card of to-do lists alone.

- **Away from its own days,** the card shows events that are over too, dimmed.
- **A page is never kept.** The next time the dashboard is loaded, the card is at its start.
- **A card that starts with the week** and shows fewer than seven days goes from one Monday to Friday to the next. See
  [Dynamic Start Date](/features/start-date-offset).

::: details When a Swipe Doesn't Turn the Page
At the very edge of the screen, swipes belong to the browser or the app. Where the days or lanes scroll sideways, a swipe
scrolls them first, and a new one at their end turns the page. The To-do view has no pages.
:::

## 🔀 Switching Between Layouts

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_view_switcher.mp4#t=0.001" width="800" height="728" loop muted playsinline controls preload="auto" aria-label="Two days of a family's calendar on a tablet in Grid; a tap on Columns lays the same two days out side by side, a tap on List stacks them under their dates, and a tap on Grid brings back the time grid"></video><br>

The switcher offers [every layout](/features/layouts): Agenda, Grid, Month and Year, and To-do on a card with lists. To
offer fewer, name them in `views`:

```yaml
view: agenda
views: [agenda, month]
toolbar:
  show: true
```

- **`view`** is where the card starts, and is always offered.
- **Each device remembers** the layout somebody picked. See [What Each Device Remembers](#what-each-device-remembers).
- **Your place comes along:** the next layout opens on the day you were at.
- **One layout alone** needs no switcher, so there is none.
- **A layout you leave out** is not loaded either. Month loads its weeks, and Year nothing until somebody opens it.

On a phone the switcher is one button with a menu. `view_switcher: false` turns it off. In the visual editor it is on
[Start & Layout Switcher](/features/editor#where-the-card-opens).

## 🗓️ Choosing How a Layout Is Drawn

The button beside the arrows says how the layout is drawn, such as "List" or "5 Days · Lanes". Press it to change that on
this device:

| Layout     | What it offers                                                                                                                                        |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Agenda** | [List](/features/list-view), [Column List](/features/column-list), [Day Cards](/features/column-view) or [Summary](/features/summary-view), and lanes |
| **Grid**   | [One day or several](/features/grid-view#one-day-or-several), and [lanes](/features/lanes)                                                            |
| **Month**  | [Full Month, Weeks or Day List](/features/month-view#full-month-weeks-day-list)                                                                       |
| **Year**   | [Planner, Month Columns or Dates](/features/year-view#planner-month-columns-dates)                                                                    |

Under the modes, − and + show fewer or more days, weeks or months, and **Auto** goes back to the card's own number.

**Lanes** turns [lanes](/features/lanes) on or off for the mode you are in: a List, Day Cards, Day or Several Days. List in
Columns has none; back on List they are as you left them. So Day can
show who has what while several days stay an overview.

::: details When Several Days Have No Room for Lanes
Where two days have no room in lanes, as on a phone, a card that starts on Several Days with lanes opens as Day. Pick
**Several Days**, and they are drawn without lanes until there is room; the switch then says "Needs a wider card: Lanes". Where only an open
[to-do sidebar](/features/todos#the-sidebar) takes the room, turning lanes on closes it.
:::

A layout's [`modes`](/features/layouts) says which it offers. The button comes with the layout switcher; `mode_button: true`
has it without one. With `false` there is none, and
each device shows the layouts as you set them:

```yaml
toolbar:
  show: true
  view_switcher: false
  mode_button: true
```

What needs more room is named at the foot of the menu, such as "Needs a wider card: Column List". What an open
[to-do sidebar](/features/todos#the-sidebar) alone leaves no room is offered all the same, and closes the sidebar. On a narrow card
the filter's chips give way first: they scroll, then fold into the filter's button. Only then does the button shorten its
name to a pictogram.

There is no button where there is nothing to choose, as on a card too narrow for a second mode. Where lanes would be the only choice, it is there only on a
v8 card with a `lanes` line.

### Choosing Who Has a Lane

With three [lanes](/features/lanes) or more, the same menu has **Separate Lanes** under **Lanes**. It says how many have one of
their own, such as "2 of 4", and a press lists them:

- **Uncheck somebody,** and their events and to-dos move to one shared lane at the end, **Others**.
- **Uncheck Others,** and that lane goes with what is in it, from [search](#searching-the-card) too. A dot on the mode button
  says so. With lanes off, everything is there.
- **Two lanes always stay,** and Others counts as one. If somebody's calendars leave the card, the next in Others gets a lane
  back.
- **Lanes grayed out for want of room?** Separate Lanes is there all the same: uncheck somebody until they fit, then turn
  **Lanes** on.

The choice counts on this device, for every layout and at full size. To have somebody start in Others on every device, write
[`lane: others`](/features/lanes#a-lane-for-everybody-else).

`time_grid → lanes_switch: false` takes **Lanes** and **Separate Lanes** out of the menu, in every layout and not in Grid alone.

## 📲 Starting Another Way on a Narrow Card

One card can open in Day Cards on the wall and in a List on a phone:

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.anna
view: agenda
agenda:
  mode: day_cards
narrow:
  view: agenda
  mode: list
```

| Option           | Type   | Default          | Description                                                                           |
| ---------------- | ------ | ---------------- | ------------------------------------------------------------------------------------- |
| `narrow → view`  | string | same as `view`   | The layout it opens in: `agenda`, `time_grid`, `month`, `year`, or `todos` with lists |
| `narrow → mode`  | string | the layout's own | One of that layout's modes. It needs `view` beside it                                 |
| `narrow → below` | number | `600`            | A card is narrow below this width, in pixels                                          |

- **The card's width counts,** not the screen's, once as it loads. Turning the phone changes nothing.
- **What somebody picked on their device** goes first, until they [reset the card](#resetting-the-card).
- **Full size** opens in what [`overlay`](/features/actions#opening-the-card-full-size) says, on a phone too.

In the visual editor it is **Narrow Cards**, on [Start & Layout Switcher](/features/editor#where-the-card-opens).

## 🔄 Refreshing the Events

The refresh button loads every calendar again now, to pick up a change made elsewhere. A check says that it is done, and an
alert that a calendar didn't answer, which is then named under the days.

## 🏷️ Showing & Hiding Calendars

The filter hides a [profile](/features/people), its events and its to-dos, on this device. It is a menu, or a row of chips
that says at the same time whose color is whose:

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_calendar_chips.mp4#t=0.001" width="800" height="742" loop muted playsinline controls preload="auto" aria-label="A family's four days in grid view with a chip for each calendar; a tap on Anna's chip hides her events and grays it, a tap on Ben's hides his, and taps on Ben's chip and then Anna's bring them back"></video><br>

```yaml
toolbar:
  show: true
  legend: chips # default: menu
```

- **A press hides,** and another shows again. The menu has **Show all** and **Hide all** too.
- **One calendar of several:** in the menu, the arrow beside a profile opens each of its calendars and lists.
- **A dot on the button** says that something is hidden here.
- **Chips without room** scroll, and on a phone they become the menu.

`legend: false` takes the filter away. There is none either where the card has one calendar and no list, unless that is hidden. In the visual editor it is **Calendar Filter**, with **Menu** or **Chips** under it.

::: details What Hiding Changes

- Limits such as `compact_events_to_show` count only what is shown, so hiding one calendar lets more of the others in.
- An event two calendars share, with `filter_duplicates`, stays while one of them is shown.
- A card with `hide_when_empty` stays while a calendar is hidden, so that it can be brought back.
- Two cards with the same YAML hide the same calendars.

:::

## 🎯 Showing One Profile With Only

With two profiles or more, each has an **Only** in the filter's menu: one press, and a shared tablet shows what is Kofi's.
Another press on it, or **×** beside "Only Kofi", shows everybody again.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_assign_only.mp4#t=0.001" width="740" height="463" loop muted playsinline controls preload="auto" aria-label="The coffee shop's back-room tablet on the week: a tap on Set up the birthday party in the sidebar opens its details, Kofi and Elif are checked under Assigned to, and Save puts K and E on the job in the sidebar and in the café's lane; then Only on Elif's row of the filter's menu leaves her shifts and the one job she shares, with Reset beside refresh"></video><br>

It shows his calendars, the to-dos [assigned to him](/features/todos#assignees-priority) on any list, and those nobody took
on his own lists. **Not assigned** shows every to-do nobody took.

## 🙈 Leaving a Calendar Out of the Filter

School holidays are there to be seen, not filtered. `show_in_legend: false` leaves a profile out of the filter, so nothing
there hides it but **Only** for somebody else:

```yaml
profiles:
  - name: Anna
    calendars:
      - calendar.anna
  - name: School Holidays
    show_in_legend: false
    calendars:
      - calendar.school_holidays
```

In the visual editor it is **Show in Calendar Filter** on the profile's page.

## 💤 Starting a Calendar Hidden

`hidden_by_default: true` is for a calendar you rarely look at, such as one that drives automations. It starts hidden, and
anyone can show it in the filter:

```yaml
profiles:
  - name: Anna
    calendars:
      - calendar.anna
  - name: Sprinkler
    hidden_by_default: true
    calendars:
      - calendar.sprinkler
```

It needs the filter: without one, or with `show_in_legend: false`, it does nothing. In the visual editor it is **Hidden by
Default** on the profile's page.

## 📱 What Each Device Remembers

What somebody chooses on the card stays on that device: the layout and how it is drawn, what the filter hides, and the
to-do sidebar. Your YAML and other devices never change.

**Editing the card keeps these choices.** Only what was chosen for a setting you change starts over, on every device:

| When you change                                                      | This starts over                 |
| -------------------------------------------------------------------- | -------------------------------- |
| `view`                                                               | the layout picked                |
| a layout's `mode`                                                    | the mode picked there            |
| `days_to_show`, or `month → weeks → count`                           | the number asked for             |
| `lanes` for a layout or a mode                                       | lanes turned on or off           |
| a profile's `hidden_by_default`                                      | whether that profile is hidden   |
| a profile's `lane`                                                   | whether it has a lane of its own |
| `todos → sidebar`, `sidebar_mode`, `sidebar_width` or `default_sort` | the same of the to-dos           |

[Full size](/features/actions#opening-the-card-full-size) remembers its own layout, mode, number of days, lanes and columns, apart
from the card's. Who has a lane is the same in both. The filter and the sidebar start there as they are on the card.

::: details When a Device Starts Over
Home Assistant doesn't tell the card which card you edited, so it goes by what stayed the same. A card saved in v8's visual
editor has a `card_id` that settles it. Without one, a device starts over where two cards on a dashboard are nearly alike
or you replace most of a card, and so does every card a template makes. A card copied to another dashboard is a new card
there.
:::

## ↩️ Resetting the Card

`reset: true` adds a button that undoes what was chosen on this device, in one press: back to the days, the layout
and the calendars the card starts with. It suits a tablet several people share. It appears only once there is something to undo.

```yaml
toolbar:
  show: true
  reset: true
```

The [`reset` action](/features/actions#resetting-from-a-tap-or-hold) does the same from a tap or a hold. The card can also
do it by itself:

## 🏠 Returning to the Start by Itself

After some minutes without a touch, a wall tablet goes back to how you set it up, so whoever comes next finds today:

```yaml
idle_return:
  minutes: 5
  devices: all
```

::: warning Both Lines Are Needed
Without `devices`, nothing goes back anywhere. `all` means every device that shows this card, phones too.
:::

| Option                  | Type                     | Default                    | Description                                                                   |
| ----------------------- | ------------------------ | -------------------------- | ----------------------------------------------------------------------------- |
| `idle_return → minutes` | number                   | -                          | Whole minutes without a touch, at least `1`                                   |
| `idle_return → devices` | `all` or conditions list | -                          | Every device, or those that meet all of these conditions                      |
| `idle_return → to`      | string or list           | `[view, today, calendars]` | What goes back: the layout and how it is drawn, the days, the calendars shown |

To name the wall alone, use Home Assistant's conditions, as for [who sees a profile](/features/people#who-sees-a-profile):

```yaml
idle_return:
  minutes: 5
  devices:
    - condition: user
      users:
        - 8a1c3f2e9b0d4c6a
    - condition: screen
      media_query: '(min-width: 1000px)'
```

A user means every device that person is signed in on, so give the tablet a login of its own, or add the size of its
screen, as here. Loading the page again brings those devices back to the start as well.

It waits while somebody types or has something open. What was left open is closed after 15 minutes, or three times
`minutes` if that is longer, unless something in it isn't saved. The width of the to-do sidebar, how a list is sorted and
what **+** adds stay as they are; the [reset button](#resetting-the-card) clears those too. In the visual editor it is **Return to Start**, on **Taps &
Refresh**.

## 🔘 Your Own Buttons

Buttons for what you do often: go back, open another dashboard, or turn on a light.

```yaml
toolbar:
  show: true
  buttons:
    - icon: mdi:arrow-left
      name: Back
      tap_action:
        action: back
    - icon: mdi:lightbulb
      name: Kitchen light
      entity: light.kitchen
      tap_action:
        action: toggle
```

Each needs an `icon`. `name` is what the tooltip and screen readers say, and `tap_action` is
[any action](/features/actions#available-actions) of Home Assistant's or the card's. In the visual editor they are under
**Your Own Buttons**, on **Card & Header**.

## 🔎 Searching the Card

Find an event a year back and a year ahead by its title, place or description, and
[to-dos](/features/todos#searching-to-dos) too. A press on a result turns the card to its day and puts a
line around it.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_search.mp4#t=0.001" width="800" height="794" loop muted playsinline controls preload="auto" aria-label="A tap on the magnifier opens the search field; zoo is typed, the matching events are listed by month, and a tap on the January result turns the card to that week and rings the event"></video><br>

- **Capitals and accents don't matter:** "zurich" finds "Zürich".
- **What is coming** is listed first, then what is over.
- **It finds what the card would show.** What your filters leave out, or the calendar filter hides, isn't found, nor what a
  [private calendar](/features/core-settings#keeping-a-calendar-private) says.
- **It finds places and descriptions you hid, too.** With `show_location: false` they are off the card, but whoever types the
  address still finds the event. Only `private` keeps them out.
- **The first search** loads two years of every calendar, which can take a while. See
  [How Search Loads](/features/performance#how-search-loads).

`search: false` takes it away.

## 🖥️ Opening the Card Full Size

`overlay: true` adds a button that opens the card over the whole dashboard. What full size shows is set
under [`overlay`](/features/actions#opening-the-card-full-size).

```yaml
toolbar:
  show: true
  overlay: true
```

## 👆 Larger Arrows & Chips

On a touch screen, `size: large` makes the arrows, the house and the chips easier to hit:

```yaml
toolbar:
  show: true
  legend: chips
  size: large
```

**→ [Header & Toolbar in the configuration reference](/reference/configuration#header-toolbar)** — every toolbar option.
