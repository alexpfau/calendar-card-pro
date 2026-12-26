# Header Toolbar

The header toolbar puts the card's own controls in its header, for anyone at the dashboard:
arrows to page through the dates, a layout switcher, a calendar filter, refresh, search, an
add-event button, a button that opens the card full size, and buttons of your own.

## 🧰 Turning the Toolbar On

One option turns the toolbar on, with every control in it except reset and the full-size button.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_family_hub_screens.png" alt="One card with its toolbar at two widths: a phone in List with the layout switcher folded into an icon dropdown showing a list icon, and a dashboard section in Grid with the layouts as icon buttons, both with ringed to-dos among the events"><br>

The [Family Hub](/guide/family-calendar) on a phone and in a dashboard section. On the phone the switcher shows pictograms, and Reset appears once the layout has been switched; in the section the calendar chips fold into the filter button. On the wall, with room for them, they are chips.

```yaml
type: custom:calendar-card-pro
title: Family
config_version: 7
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

With the toolbar on, the header is two rows above the events: the actions in the top row, and
under them the month the days on screen start in, with the arrows at its end. The card's title
becomes a small label over the month, and the month is the card's headline, so `title_font_size`
and `title_color` style it instead. A card without a title has no label over the month. The top
row is left out while it holds no control, and a toolbar with every control turned off draws
nothing at all. With the toolbar off, the header is exactly what it always was.

| Control                                          | Option          | Where                                                                 | Default               |
| ------------------------------------------------ | --------------- | --------------------------------------------------------------------- | --------------------- |
| [Sidebar button](/features/todos#the-sidebar)    | `todos`         | Top row, first, on a card with to-do lists                            | On                    |
| [Calendar filter](#showing-hiding-calendars)     | `legend`        | Top row, first, or after the sidebar button; chips in the month's row | `menu`                |
| [Add button](/features/actions#add-event-button) | `add_event`     | Top row, after the filter's button, if any                            | On                    |
| [Your own buttons](#your-own-buttons)            | `buttons`       | Top row, after the add button, if any                                 | None                  |
| [Layout switcher](#switching-between-layouts)    | `view_switcher` | Top row, in the middle                                                | On                    |
| [Reset](#resetting-the-card)                     | `reset`         | Top row, before refresh                                               | Off                   |
| [Refresh](#refreshing-the-events)                | `refresh`       | Top row, after reset                                                  | On                    |
| [Search](#searching-the-card)                    | `search`        | Top row, after refresh                                                | On, with `navigation` |
| [Open full size](#opening-the-card-full-size)    | `overlay`       | Top row, last                                                         | Off                   |
| [Date navigation](#paging-through-dates)         | `navigation`    | Month's row, at the end                                               | On                    |

Each control can be turned on or off inside the block. `show: false` hides the whole toolbar and
keeps those choices for when it is turned back on:

```yaml
toolbar:
  show: true
  reset: false
```

The commands in the top row are icons, each named in its tooltip by Home Assistant's own word,
and your own buttons by their `name`. The layout switcher names its layouts in words, List, Columns,
Grid and Month, wherever the card is wide enough for them beside the commands, and shows a
pictogram for each where it is not, with the name as its tooltip.

::: details Narrow Cards & Languages

- A language with longer words keeps the switcher's pictograms until its words fit.
- Home Assistant's own words, such as Search, Refresh, Previous and Next, are in the language of
  your Home Assistant profile, whatever the card's `language` option says.
- The month and the calendar chips are always words, and the arrows and the home button are
  always icons.
- On a narrow card the add button and your own buttons fold into a menu; see
  [Your Own Buttons](#your-own-buttons). Narrower still, the layout switcher folds into one button;
  see [Switching Between Layouts](#switching-between-layouts).

:::

The toolbar's options are listed under [Header](/reference/configuration#header) in the
configuration reference.

## 📆 Paging Through Dates

The date navigation lets anyone look ahead or back without editing the card. Arrows at the end
of the month's row page through the days, the month opens a date picker, and the house between
the arrows returns to the days the card opens with, or scrolls back up to them. It comes with the
toolbar, and on a touch screen a swipe pages too.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_swipe.mp4#t=0.001" width="390" height="685" loop muted playsinline controls preload="auto" aria-label="A two-day list card on a phone: two swipes to the left page forward to Wednesday and then Friday, and two swipes to the right page back to Monday"></video><br>

On a phone, a swipe to the left shows the next days and a swipe to the right the previous ones.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_date_picker.png" alt="A wide grid with its month pressed: a panel titled Choose a date hangs from October 2026, with arrows either side of the month and the year, the weeks of October from Monday with today, the 21st, filled, the weekend shaded, and Today and Cancel at its foot"><br>

Press the month to choose a day, in this month or any other.

```yaml
type: custom:calendar-card-pro
config_version: 7
profiles:
  - name: Anna
    calendars:
      - calendar.anna
  - name: Ben
    calendars:
      - calendar.ben
days_to_show: 7
start_date: start_of_week
toolbar:
  show: true
```

- **The arrows** move by as many days as the card shows, a week here. Where Columns or Grid
  draw fewer days on a narrow card, they move by the days drawn, so no day is skipped. A layout
  with its own `days_to_show` pages by its own count, and Month moves a whole month, or a page of
  [the coming weeks](/features/month-view#the-coming-weeks); see
  [Paging Through Months](/features/month-view#paging-through-months). A card starting
  `start_of_week` that shows fewer than seven days pages within each week: Monday to Friday is
  followed by the next Monday to Friday, and a narrow one walks the week by the days it draws and
  then skips to next Monday, so the days between never appear.
- **The house** returns to the days the card opens with, the window
  [`start_date`](/features/start-date-offset) sets. Its tooltip says "Today", or names the day
  the window starts on when that window does not include today (`start_date: today+7`, a fixed
  date). In Month it says "Today" while the month shown is today's, and otherwise names that
  month.
- **The month** names the page by its first day: the week of November 30 to December 6 reads
  "November 2026". Press it to open the date picker, then choose a day to go to its page. The
  card still lines up its pages as usual, so a week card starts its week on the usual day. On a
  narrow card the month is shortened to "Nov 2026".
- **A swipe** across the days on a touch screen pages as the arrows do, the other way round in
  right-to-left languages. A tap on an event still opens it, a swipe that starts on one never
  does, and scrolling up and down works as before. A mouse uses the arrows.

`navigation: false` removes the arrows and swiping, and leaves the month as plain text. Month's
[Day List](/features/month-view#the-list-beside-the-month) then ends with the weeks on screen.

While the card is paged away from its own days:

- ended events are shown, dimmed, even with `show_past_events: false`;
- `hide_when_empty` does not hide the card, so an empty page keeps its arrows (on the card's
  own days it hides the card as before);
- the add button suggests the first day on screen, unless the page includes today.

The page is never saved. A reload, a change to the card's configuration, the dashboard entering
edit mode and the [reset button](#resetting-the-card) all bring the card back to its own days.
Switching layouts keeps the date in view; see [Switching Between Layouts](#switching-between-layouts).

::: details More About Paging

- The month's tooltip gives the exact dates on screen, and a screen reader announces them after
  each press.
- In the picker, use the arrows to browse, or press the month or year to jump directly to
  another one. It follows the card's language, time zone and first weekday. **Today** goes to
  today's date; the toolbar's house takes you back to the days the card opens with, which may
  be different. Cancel, Escape or a press outside leaves the card where it was.
- From a focused day, the arrow keys move by day or week, Home and End go to the ends of the
  week, and Page Up and Page Down move by month. Hold Shift with Page Up or Page Down to move
  by year. Enter or Space chooses the focused day.
- On a card narrower still, the month is cut short. Which form is drawn follows the card's width
  and language, never the month on screen, so it does not change as you page.
- A new page slides in from the side it comes from, a little less far after the arrows than after
  a swipe. With reduced motion turned on in the device's settings, the page changes without any
  movement. A list that scrolls inside the card shows it from its top, and Grid stays at the hours
  you scrolled to.
- Swiping is left alone at the very edge of the screen, where the browser and the Home Assistant
  app have swipes of their own. [List lanes](/features/lanes#how-narrow-a-lane-may-be), and a grid
  or a column card whose days [`min_days_fallback: cramp`](/features/grid-view#fitting-narrow-cards)
  holds wider than the card, scroll sideways and keep scrolling until the end. Once the scroll
  settles, start a new finger swipe past that same edge to turn the page. The swipe that reaches
  the edge never turns the page. In a crammed grid or column card, the new page opens at its first
  day, and in scrolling list lanes at the first lane. Where one day of a grid
  [scrolls its lanes](/features/lanes#how-narrow-a-lane-may-be), a swipe over the hours never turns
  the day; one on the date does.
- The [To-dos view](/features/todos) takes no swipe: a flick on it, its heading included, leaves
  the calendar behind it on the page it was on.
- At midnight a paged card stays on its dates while its own days move on.
- A list in [latest-first order](/features/list-view#event-order) is named by the day at its
  top, its last: the month, the house's tooltip away from today and the date picker all read
  that day. The arrows still move forward and back in time.
- The pages you have seen are kept in memory while the dashboard is open; see
  [What the Card Keeps](/features/performance#what-the-card-keeps).

:::

::: tip Nothing Pages While You Edit
In the card editor's preview, and on a dashboard in edit mode, the date navigation is drawn but
does nothing, and the card shows the days it opens with.
:::

## 🔀 Switching Between Layouts

The layout switcher lets each device show the card as Agenda, Grid, Month or
[Year](/features/year-view) without editing it, so a wall tablet can show Grid while a phone keeps
Agenda. Agenda is List, its Summary or Day Cards, the
Columns layout, whichever you last picked in [the mode menu](#choosing-how-a-layout-is-drawn). The
switcher comes with the toolbar, wherever the card offers more than one layout.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_view_switcher.mp4#t=0.001" width="800" height="728" loop muted playsinline controls preload="auto" aria-label="Two days of a family's calendar on a tablet in Grid; a tap on Columns lays the same two days out side by side, a tap on List stacks them under their dates, and a tap on Grid brings back the time grid"></video><br>

Each press redraws the same two days: as Columns, then as List, then as Grid again.

It offers every layout by default. `view_switcher_layouts` offers those it names, from `list`,
`column`, `grid`, `month` and `year`, and the layout in `view` always, whether the list names it or
not; `list` and `column` both come under Agenda:

```yaml
toolbar:
  show: true
  view_switcher_layouts: [list, grid]
```

::: warning Changed In v8
The switcher now offers Year too, on every card that doesn't name its layouts itself. Nothing of a
year loads until someone opens it. To leave Year out, name the others; see
[The Layout Switcher Offers Year](/guide/upgrading#the-layout-switcher-offers-year).
:::

::: warning Changed In v6
The switcher now offers Month too. A card that can switch to Month loads its six weeks as well as
its own days, and with `hide_when_empty` it stays on the dashboard while the month holds an event,
even when its own days are empty. To offer only the three layouts of v5, name them:

```yaml
toolbar:
  show: true
  view_switcher_layouts: [list, column, grid]
```

See [What Else Changes on an Existing Card](/guide/upgrading#what-else-changes-on-an-existing-card).
:::

- **The configured `view` is where the card starts.** Each device remembers its own switch in its
  browser, never in the configuration. It stays when the card is edited, unless the edit changes
  `view` itself, and the [reset button](#resetting-the-card) returns one device to `view`. See
  [What Each Device Remembers](#what-each-device-remembers).
- **Horizontal buttons give the change a direction.** The new layout slides in from the side of
  the button you chose. That direction reverses in right-to-left layouts. A choice from the
  collapsed menu still fades in, and neither transition plays when the system asks for less motion.
- **Swipe across the switcher** on a touchscreen to move to the next or previous offered layout,
  including To-do if offered. This works on the folded button too, without opening its menu.
  When a folded layout button sits beside To-do, swiping still follows the full order;
  tapping the layout button from To-do returns to the layout it shows.
  Swiping stops at either end, and a vertical swipe still scrolls the dashboard.
- **The same days, nothing reloaded.** List, Columns and Grid start on the same date, since
  `start_date` is shared, and Month opens the month holding it. `days_to_show` is shared too,
  unless a layout sets its own; see
  [Showing a Different Number of Days in Each Layout](/features/layouts#showing-a-different-number-of-days-in-each-layout).
  Options set in a layout's own `list:`, `column:`, `time_grid:` or `month:` block come with it.
- **What you were reading comes along.** On a card whose events scroll inside it, List, Columns and
  Grid show the event that was at the top, and stay on the page they were on where that holds its
  day. Switch back without scrolling, turning the page or choosing a day in between, and every layout
  is exactly where you left it. The same holds for To-do and back, and for opening or closing the
  [sidebar](/features/todos#the-sidebar).
- **Columns and Grid need room.** On a card too narrow for even their fewest days, one by
  default, they draw as a list until the card is wide enough again, and the switcher marks Agenda
  meanwhile. Columns keeps every day instead where the toolbar has no date navigation. See
  [Column View](/features/column-view) and [Grid View](/features/grid-view).
- **On a phone it folds into one button.** Where the top row has no room for a pictogram per
  layout, the switcher becomes one wider button showing the pictogram of the layout on screen and
  a small arrow, so the top row stays on one line. A tap opens a menu of the layouts, each with its
  pictogram and name, the one on screen checked. It folds only once the add button and your own
  buttons have moved into their menu, and comes back as the card widens.
- **To-do joins the layouts on a card with to-do lists.** It comes last, after a thin rule, and
  opens the [To-dos view](/features/todos#the-to-dos-view) in the card's place. A
  `view_switcher_layouts` you write offers it where it names `todos`; one without `todos` leaves
  the card [without a To-dos view](/features/todos#without-a-to-dos-view), unless `view: todos`
  starts the card there.
- **In the visual editor** the Layout Switcher chip on Card & Header turns it on and off, and **Layouts in
  Switcher**, on [Start & Layout Switcher](/features/editor#where-the-card-opens), has a checkbox per layout.
  Agenda is one: which of its modes viewers get is **Viewers Can Pick**, on Agenda's Which Events.

::: details More About Switching

- **Your place comes along.** The next layout opens on the day you picked in the date panel or
  [Narrow Month](/features/month-view#the-narrow-month), as long as that day is still on the page.
  Otherwise it keeps the date in view if you've paged away. Choosing Today while already home
  leaves each layout to open on its own starting days. The home button takes each layout back there; see
  [Paging Through Months](/features/month-view#paging-through-months).
- **Month opens today's month** when `start_date` is Tomorrow or Start of Week. The card reloads
  its events to switch only to carry you to days it has not loaded yet, such as from a day picked on a narrow
  month, which it loads as paging does.
- **List draws every one of its days; Columns and Grid draw as many as fit** the card's width, as
  close to today as the range allows, or from the first day of a page the
  [date navigation](#paging-through-dates) has moved to. Month always draws six whole weeks; see
  [Month View](/features/month-view).
- **A layout too narrow to draw stays picked.** Where the card draws a list in its place, the
  switcher marks Agenda, so it always marks what you see, and the layout you picked comes back once
  the card is wide enough again, as when a tablet is turned. Every layout it offers stays pressable
  at any width; pressing Agenda there makes it your pick. A switcher that does not offer Agenda
  keeps marking the layout picked.
- **The card's height follows its layout,** so other cards on the dashboard may move when it
  switches.
- **Reset fades the restored view in place,** without a slide. With reduced motion turned on
  in the device's settings, it appears at once.
- **Resizing the card counts as a change.** Even resizing it in a sections dashboard returns every
  device to `view`; see [What the Card Keeps](/features/performance#what-the-card-keeps).
- **A layout left out is also left out of what the card loads,** so leaving `month` out keeps the
  card's load to its own days. Year asks for its events only once it is opened, so offering it costs
  nothing. A list that comes to one layout, or none, draws no switcher.
  `view_switcher: false` turns the switcher off and keeps the list for when it is turned back on.
- **In the editor's checkboxes** the starting layout's stays checked, and so does the last other
  one. Making the one other layout the list names the one the card opens in adds the layout it
  leaves, so the switcher stays. A list written in YAML that offers the starting layout alone
  shows a line under the checkboxes saying no switcher is drawn until a second layout is checked.

:::

::: tip Trying Layouts in the Editor
The visual editor's preview lets you try the configured layout switcher without saving your
choice. Columns and Grid fit the preview's width using the same rules as on the dashboard.
Changing the configuration restores the starting layout.
[Layout-specific pages](/features/editor#options-for-the-selected-view) still preview the layout
you are editing.

On a dashboard in edit mode, the switcher stays inactive and the card shows its configured `view`.
On a dashboard outside edit mode, Columns and Grid follow their normal width and paging rules.
:::

## 🗓️ Choosing How a Layout Is Drawn

The mode button stands at the end of the heading row, beside the arrows, and names how the layout is
drawn now: "List", "5 Days", "5 Days · Lanes". Press it to draw the layout another way, on this
device only. It comes with the [layout switcher](#switching-between-layouts), so a toolbar has it unless
the switcher is off. `mode_button` turns it on or off by itself, here on a card without a switcher:

```yaml
toolbar:
  show: true
  view_switcher: false
  mode_button: true
```

| Option                  | Type              | Default | Description                                                                                      |
| ----------------------- | ----------------- | ------- | ------------------------------------------------------------------------------------------------ |
| `toolbar → mode_button` | boolean or string | `auto`  | `auto`: there while `view_switcher` is on; `true`: always there; `false`: never, switcher or not |

In the visual editor it is the **Mode Button** chip beside **Layout Switcher**, under Card & Header ›
Toolbar. It goes on and off with Layout Switcher until you press it yourself. Full-Size Settings has
one for the card opened full size, which follows the switcher there.

| Layout     | What the menu offers                                                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Agenda** | **List**, events in order; **[Summary](/features/summary-view)**, each day in short lines; or **Day Cards**, a column per day; and **List in Columns** |
| **Grid**   | **Day**, one day hour by hour, or several days side by side; and **Lanes**, one per profile                                                            |
| **Month**  | **Full Month**, **Weeks**, the coming weeks, or **Day List**, a small month and its days                                                               |

Below the modes, a line sets how many days or weeks are drawn:

- **− and +** draw one fewer or one more, at once. + stops at what fits the card.
- **Auto** goes back to the number set for the card, `days_to_show` or the Month layout's `weeks`.
- **A number you asked for is kept** where fewer fit. The menu then says "7 where there is room",
  and the days come back by themselves on a wider card.

While the list is drawn and has room for two columns or more, the switch **List in Columns** runs its
days [side by side](/features/list-view#list-in-columns), or down one column again.

Wherever [lanes](/features/lanes) are drawn, in List, Day Cards or Grid, and there are three or more to
draw, **Separate Lanes** says how many people have one of their own, such as "2 of 4". Press it for the list:

- **Uncheck somebody** and their events move to one shared lane at the end, **Others**.
- **Uncheck Others** and that lane goes, with its events. The mode button then has a dot, as the
  filter's button has while it hides somebody. With Lanes off, everything shows again.
- **At least two lanes stay**, Others counting as one.

Each device remembers its choices: a mode for each layout, a number for each mode, Lanes for Grid,
who has a lane of their own and List in Columns. The full-size card keeps its own, but for who has a
lane, which is one choice for both and for every layout. The [reset button](#resetting-the-card) forgets them, and an
edit of the card only the one it is about; see
[What Each Device Remembers](#what-each-device-remembers).

::: details More About Modes

- **The button is there only where there is something to choose.** A card too narrow for a second
  mode or for columns has none, a [narrow month](/features/month-view#the-narrow-month) among them, unless the card
  is set to Weeks, whose number it then holds. A mode that needs a wider or a taller card is left out
  of the menu, whose last line names it; a pick waits until there is room.
- **Without it the card stays as you set it:** each layout opens in its own mode, with its own number
  of days or weeks, and what a device picked before is left out. A list under a layout's `modes` says
  what the menu offers where there is one; it doesn't bring the button.
- **Your place comes along.** Day opens the day in view, today where the card is at home, and the
  menu names it before you press.
- **Over a [pressed day](/features/actions#opening-a-day)** the button holds **Lanes** alone, where two or more lanes could be drawn.
  Turning it on or off there counts for all of Grid. With three lanes or more, Separate Lanes is there too.
- **Somebody new has a lane.** The device remembers whom you moved, so a profile you add later starts
  as you write it. `time_grid → lanes_switch: false` leaves Separate Lanes out as well, in every layout.
- **On a narrow card** the date takes its short month first, "Dec 2026", then the button shows a
  pictogram of the mode instead of its name. The year goes only where the two still don't fit.
- **Weeks go from one to six.** Several days start at two and Day Cards at one, or at the layout's
  `min_days_to_show` where it is set.
- **Changing the mode rarely loads anything.** Weeks loads the ones past the month. Asking for more
  days than the card is set to loads them once you stop pressing.
- **While the dashboard is edited** the button shows the card's own mode and opens nothing.

:::

## 📲 Starting Another Way on a Narrow Card

One card can open in Day Cards on the wall and in List on a phone. `narrow` says what the card opens
in where it is narrow:

```yaml
type: custom:calendar-card-pro
config_version: 8
view: agenda
agenda:
  mode: day_cards
narrow:
  view: agenda
  mode: list
profiles:
  - calendars:
      - calendar.anna
```

| Option           | Type   | Default          | Description                                                                                      |
| ---------------- | ------ | ---------------- | ------------------------------------------------------------------------------------------------ |
| `narrow → view`  | string | same as `view`   | The layout a narrow card opens in: `agenda`, `time_grid`, `month`, `year`, or `todos` with lists |
| `narrow → mode`  | string | the layout's own | One of that layout's modes, such as `day_cards`, `day` or `weeks`                                |
| `narrow → below` | number | `600`            | The card is narrow below this many pixels of its own width                                       |

In the visual editor these are under **Narrow Cards** on
[Start & Layout Switcher](/features/editor#where-the-card-opens): **Narrow Cards Open In**, then its
mode, for all but Year and To-dos, and **Narrower Than**.

- **It is the card's own width that counts**, not the screen's. A phone held upright is narrow, and so
  is a card in a dashboard column under 600 px.
- **It is decided once, as the card loads.** Turning the device, resizing the window or opening the
  to-do sidebar changes nothing.
- **What someone picked on their device goes first.** The [reset button](#resetting-the-card) brings
  that device back to this start.
- **The layout and the mode are always offered there.** A narrow card has them in its
  [layout switcher](#switching-between-layouts) and its mode button, even where your lists leave them
  out. On a wide card the lists stay as you wrote them.
- **At full size** the card opens in what `overlay` says, on a phone as well.

::: details When a Mode Doesn't Fit a Narrow Card

- Full Month becomes the [narrow month](/features/month-view#the-narrow-month), whatever its mode says.
  Weeks draws its weeks over the day's list.
- `mode` is read only beside `view`. One the layout doesn't have is left out, and the layout opens in
  its own.

:::

## 🔄 Refreshing the Events

The refresh button loads the events again now, rather than at the next `refresh_interval`. It
asks Home Assistant for every calendar on the card, however recent the events it holds, which is
how to pick up a change made somewhere else without reloading the dashboard. It is on whenever
the toolbar is, and `refresh: false` takes it away:

```yaml
type: custom:calendar-card-pro
title: Family
config_version: 7
profiles:
  - name: Anna
    calendars:
      - calendar.anna
  - name: Ben
    calendars:
      - calendar.ben
toolbar:
  show: true
  refresh: false
```

While the card loads, the button's icon turns, in place of the small spinner the card otherwise
shows in its corner. After a press it shows a check for a moment, or an alert where a calendar
could not be loaded, and the card names that calendar at its foot, as it
[always does](/features/performance#when-a-calendar-fails-to-load). A press does nothing while
the card is already loading, or until the button is itself again.

The same refresh is available as a [tap or hold action](/features/actions#refreshing-from-a-tap-or-hold),
for a card that should not carry a button.

## 🏷️ Showing & Hiding Calendars

The calendar filter lets anyone hide or show each [profile](/features/people)'s events and to-dos
on this device, without editing the card. It comes with the toolbar as a menu, or as a row of chips
that doubles as a key to the profiles' colors.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_calendar_chips.mp4#t=0.001" width="800" height="742" loop muted playsinline controls preload="auto" aria-label="A family's four days in grid view with a chip for each calendar; a tap on Anna's chip hides her events and grays it, a tap on Ben's hides his, and taps on Ben's chip and then Anna's bring them back"></video><br>

Here `legend: chips` hides Anna's events and then Ben's, and a press on Ben's chip and then Anna's shows them again.

By default, `legend: menu`, it is a button at the start of the top row that opens a menu with a
row for each profile under a **Show all** and a **Hide all** button: a check while it shows, the
profile's avatar, and its `name`, else its Home Assistant person's or first calendar's name, in
bold. `legend: chips` shows a chip for each profile
instead, led by its [avatar](/features/people#name-color-avatar), in the month's row under the
layout switcher, and `legend: false` takes the filter away:

```yaml
type: custom:calendar-card-pro
title: Family
config_version: 7
profiles:
  - name: Anna
    color: '#e53935'
    calendars:
      - calendar.anna
  - name: Ben
    color: '#1e88e5'
    calendars:
      - calendar.ben
  - name: Family
    calendars:
      - calendar.family
toolbar:
  show: true
  legend: chips
```

In the visual editor, the **Calendar Filter** chip under Card & Header › Toolbar turns the filter
on and off, and while it is pressed, **Calendar Filter shows**, under the controls, picks **Menu**
or **Chips**. Pressed on again, it comes back in the form the card had or was last given there
while the editor is open, else as a menu.

**What a card draws of it depends on what there is to hide:**

| On the card                                                        | `legend: menu`                     | `legend: chips`                                                   |
| ------------------------------------------------------------------ | ---------------------------------- | ----------------------------------------------------------------- |
| One calendar or list                                               | Nothing                            | Nothing                                                           |
| One profile with two or more                                       | The button, a row for each         | The same: a chip could only turn the whole card off               |
| Two profiles with one each                                         | The button, a row for each profile | Two chips                                                         |
| Three or more profiles, one with several calendars, or to-do lists | The button, a row for each profile | Chips, with the button beside them for what a chip can't do alone |

- **Only what the filter offers counts**, so a profile
  [left out of it](#leaving-a-calendar-out-of-the-filter) or one this viewer
  [can't see](/features/people#who-sees-a-profile) doesn't. A profile with no calendar or list of
  its own does count: hiding it hides the to-dos assigned to it.
- **Whatever is hidden stays in reach.** A card with a single calendar keeps the button while this
  device hides it, and always where it [starts hidden](#starting-a-calendar-hidden).

- **Each chip is a switch.** A press hides that profile's events, and its to-dos, and turns its
  chip gray, and another press shows them again. A profile is one chip however many calendars it
  holds, and the chips follow the order the profiles are written in.
- **A profile with two or more calendars and lists opens in the menu**, by the chevron beside it,
  to each of them, as the editor's **All Calendars & Lists** lists them, each led by a calendar's
  or a list's icon. Each one there hides on its own. A profile's avatar in the menu wears a ring
  in its color, as in the editor, and every name is in the text color. While part of a profile is hidden its avatar
  fades, on its chip and in the menu, and its check becomes a dash; a press on the profile's own
  row or its chip shows all of it again.
- **Show all and Hide all** sit above the profiles in the menu. They come with every menu, the
  one chips fold into included, and never sit among the chips. Each is dimmed while it has
  nothing to change.
- **A line at the menu's foot** says how far it reaches: every layout of the card, on this device.
- **Chips that don't all fit scroll sideways** between the month and the arrows, as long as at
  least three whole chips fit. The strip's edge fades out on a side with more chips beyond it,
  and only there. The filter button joins the top row while they scroll, so every calendar is
  still one press away.
- **Narrower still, the chips fold into the filter button**, as on most phones: the card draws
  exactly what `legend: menu` draws, and the chips come back once the card is wide enough again,
  as when a tablet is turned. Whether three chips fit depends on their names, so a card with
  long names folds where one with short names scrolls.
- **The To-dos view draws the menu's button**, never the chips, so they never crowd the view's
  heading. The calendar's layouts keep the chips; see
  [The To-dos View](/features/todos#the-to-dos-view).
- **The filter button carries a dot** while this device hides a calendar or list the card doesn't
  [start hidden](#starting-a-calendar-hidden), so a card filtered behind a closed menu still says
  so. Beside chips, which gray out themselves, it carries none. Its tooltip names who is hidden, and
  a screen reader hears it with the button's name.
- **With every calendar hidden, the card says so** in place of its days, "Every calendar is hidden by
  the filter.", with a **Show all** button. A card whose shown lists have dated to-dos on those days
  draws the days with them instead, and the [Day Panel](/features/month-view#the-day-panel) of a day
  whose events are hidden says who is, with the same button.
- **A list shares its profile's chip.** On a card with to-do lists the menu has one heading,
  **Profiles**, over every profile in the order written, those of lists alone included; see
  [Hiding Lists With the Filter](/features/todos#hiding-lists-with-the-filter).
- **On a card with two or more profiles, the menu offers Only**, which shows one profile alone; see [Showing One Profile With Only](#showing-one-profile-with-only).

::: details Scrolling the Chips

- **A mouse wheel** scrolls the chips sideways while the pointer is over them, and scrolls the
  page again at either end. A trackpad and a finger scroll them as any row does.
- **Dragging with a mouse** scrolls them too. A press that moves more than a few pixels is a
  drag, and turns no calendar on or off.
- **With the keyboard**, Tab moves from chip to chip as always, and a chip cut by the edge
  scrolls fully into view, its focus ring clear of the fade.
- **Screen readers** find every chip in the group, scrolled out of sight or not, and the filter
  button names how many calendars it lists ("Calendar filter, 10 calendars").
- **In a high-contrast mode** a dashed line at each edge with more chips takes the fade's place.
- **Right-to-left**, the strip starts at the right and fades on the left first.

:::

Each device remembers which calendars it hides, also after the card is edited; see
[What Each Device Remembers](#what-each-device-remembers). The
[reset button](#resetting-the-card) shows every calendar again on one device, except one that
[starts hidden](#starting-a-calendar-hidden).

::: details More About the Filter

- **Hiding changes what is drawn, never what is loaded,** so a press redraws at once and costs no
  request; a hidden calendar that fails to load is still named at the card's foot.
- **Everything that counts events counts only those of the calendars shown.** With
  `filter_duplicates`, an event two calendars share is drawn from the first calendar shown, so
  hiding the one that drew it hands it to the next instead of removing it.
  `compact_events_to_show` and `compact_days_to_show` are filled from the calendars shown, so
  hiding one lets more of the others in.
- **`hide_when_empty`** acts only while every calendar is shown. A card emptied by the filter
  stays, with its filter, so the calendars can be brought back.
- Opening the editor and closing it without a change forgets nothing, and paging and switching
  layouts keep the hidden calendars.
- A calendar listed twice under one profile, such as one split by `event_type`, is part of the
  profile's one chip and one row in its menu split, and a calendar under
  [two profiles](/features/people#one-calendar-in-two-profiles) is under each of their chips. Its
  events show while any profile showing it does.
- A profile can be left out of the filter altogether; see
  [Leaving a Calendar Out of the Filter](#leaving-a-calendar-out-of-the-filter). One can also
  start hidden; see [Starting a Calendar Hidden](#starting-a-calendar-hidden).
- A profile its [visibility conditions](/features/people#who-sees-a-profile) hide has no chip or
  row while they hide it, and the filter cannot bring it back. One whose conditions leave this
  viewer a single calendar, and no list, has no chevron: its row is that calendar's.
- A long name is cut short on its chip with an ellipsis, and shows in full as the chip's tooltip.
  In the menu a profile's name takes two lines at most, then an ellipsis, and shows in full as
  its row's tooltip.
- Two cards with the same configuration share their hidden calendars, and a press on either
  changes both at once, in other tabs and windows of the same browser too.

:::

::: tip Nothing Hides While You Edit
In the card editor's preview, and on a dashboard in edit mode, every calendar is shown, and the
chips and the filter button do nothing.
:::

## 🎯 Showing One Profile With Only

**Only** shows one profile's calendars and to-dos and hides everything else, so on a shared wall
tablet each worker sees what is theirs in one press, and the next one switches in one more.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_assign_only.mp4#t=0.001" width="740" height="463" loop muted playsinline controls preload="auto" aria-label="The coffee shop's back-room tablet on the week: a tap on Set up the birthday party in the sidebar opens its details, Kofi and Elif are checked under Assigned to, and Save puts K and E on the job in the sidebar and in the café's lane; then Only on Elif's row of the filter's menu leaves her shifts and the one job she shares, with Reset beside refresh"></video><br>

It is chosen in the calendar filter's menu on a card whose toolbar shows the filter and that has two
or more [profiles](/features/people), and needs no option of its own. A card without to-do lists needs
two profiles that each hold a calendar. The [Coffee Shop](/guide/coffee-shop) story's card, with two of its staff:

```yaml
type: custom:calendar-card-pro
config_version: 7
profiles:
  - id: kofi
    name: Kofi
    color: '#00897b'
    calendars:
      - entity: calendar.cafe_shifts
        allowlist: Kofi
  - id: elif
    name: Elif
    color: '#c2185b'
    calendars:
      - entity: calendar.cafe_shifts
        allowlist: Elif
  - id: cafe
    name: Café
    color: '#795548'
    avatar: mdi:coffee
    calendars:
      - calendar.cafe_bookings
    todo_lists:
      - todo.cafe_jobs
toolbar:
  show: true
  legend: chips
```

- **Each profile's row in the menu ends in Only.** A press on Kofi's shows Kofi alone, and a press
  on it again shows everyone. The menu stays open, so the next person is one press away. On a card
  that [assigns to-dos](/features/todos#assignees-priority), **Not assigned** at the menu's end
  shows the to-dos nobody took.
- **The filter's button stays beside the chips**, so Only is one press away at every width: on a card
  with to-do lists always, on one without from three chips on. With two, a press on the other chip
  does the same. Under Only every chip but the one shown is gray; where the chips fold
  into the button, as on most phones, and in the To-dos view, a line under the heading says so,
  **Only Kofi**, and its **×** shows everyone again.
- **Only Kofi shows Kofi's calendars, every to-do assigned to him on any list, and the to-dos
  nobody took on his own lists**, and hides the rest: other profiles' calendars, the Café's
  bookings among them, and the to-dos nobody took on other lists. His shifts stay, since the shift
  schedule under his profile is his. A to-do on one profile's own list assigned to another is under Only that
  other profile.
- **Only Not assigned** shows every to-do nobody is assigned, on every list, and no calendar.
- **A profile that holds one list and nothing else** is shown in the menu as that list, by the
  profile's name: **Only** on its row shows the list's to-dos nobody took, and any assigned to the
  profile itself.
- **With `todos → assignees: false`**, Only shows a profile's own calendars and lists, whatever
  their to-dos' notes say, and **Not assigned** is not offered.
- **The chips keep their own choices.** Only shows everyone again exactly as the chips were. A
  press on a chip, a checkbox, **Show all** or **Hide all** leaves Only: that chip turns from what
  it showed, and every other chip comes back as it was.
- **Each device remembers Only**, with the chips. It stays when the card is edited, for as long as
  the card holds that profile, and the [reset button](#resetting-the-card) shows everyone again.

::: details More About Only

- Only works after each profile's [visibility conditions](/features/people#who-sees-a-profile): it
  never shows what they hide from this viewer.
- A profile [left out of the filter](#leaving-a-calendar-out-of-the-filter) hides under Only too,
  unless it is the one shown.
- A calendar in a profile of its own, such as a shared shift schedule, hides under Only with everything
  else, the viewer's own shifts on it included. To keep a shift in view, give each worker a
  calendar of their own, or put the schedule under each worker's profile, filtered to their name, as
  the [Coffee Shop](/guide/coffee-shop) does; see
  [One Calendar in Two Profiles](/features/people#one-calendar-in-two-profiles).
- Two cards with the same configuration share Only, as they share their hidden calendars, in other
  tabs of the same browser too. Opened full size, the card starts with the Only it was opened with.
- While the card is being edited, Only shows everyone and the menu's **Only** does nothing.

:::

## 🙈 Leaving a Calendar Out of the Filter

`show_in_legend: false` leaves a profile out of the calendar filter, for a calendar that is on the
card to be seen rather than filtered. It takes no chip and no row in the menu, and no chip hides
its events and to-dos, Hide all included; they show unless [Only](#showing-one-profile-with-only)
shows another profile, which keeps of them only the to-dos assigned to that profile.

```yaml
type: custom:calendar-card-pro
title: Family
config_version: 7
profiles:
  - name: Anna
    color: '#e53935'
    calendars:
      - calendar.anna
  - name: Ben
    color: '#1e88e5'
    calendars:
      - calendar.ben
  - name: School Holidays
    color: '#1e88e5'
    show_in_legend: false
    calendars:
      - calendar.school_holidays
toolbar:
  show: true
  legend: chips
```

| Option                      | Type    | Default | Description                                                                                                                                                                           |
| --------------------------- | ------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles → show_in_legend` | boolean | `true`  | `false` leaves the profile out of the calendar filter, as a chip and in the menu; no chip hides its calendars' events and its lists' to-dos, though Only showing another profile does |

Here the filter has a chip for Anna and one for Ben, and the school holidays are drawn in Ben's
blue without a chip of their own.

- **Its events and to-dos show,** even on a device that hid the profile before it was left out,
  unless [Only](#showing-one-profile-with-only) shows another profile alone.
- **A card whose every profile is left out has no filter,** exactly as with `legend: false`, and
  neither has one left with a single calendar or list to hide.
- **In the visual editor** it is the **Show in Calendar Filter** switch on the profile's page,
  under **Calendar Filter & Lane**, offered while the toolbar shows a filter.

## 💤 Starting a Calendar Hidden

`hidden_by_default: true` starts a profile hidden in the calendar filter, for a calendar you want on
the card but rarely need to see, such as one whose events drive automations. Anyone can show it
with its chip or its row in the menu, and the device remembers that, as it remembers any other
choice in the filter.

```yaml
type: custom:calendar-card-pro
title: Family
config_version: 7
profiles:
  - name: Anna
    color: '#e53935'
    calendars:
      - calendar.anna
  - name: Ben
    color: '#1e88e5'
    calendars:
      - calendar.ben
  - name: Sprinkler
    hidden_by_default: true
    calendars:
      - calendar.sprinkler
toolbar:
  show: true
  legend: chips
```

| Option                         | Type    | Default | Description                                                                                                                                                                   |
| ------------------------------ | ------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles → hidden_by_default` | boolean | `false` | `true` starts the profile hidden in the calendar filter, its calendars and its lists, on every device that has not chosen otherwise; its chip or its row in the menu shows it |

Here the sprinkler schedule's chip starts gray, and its events stay off the card until someone
presses it.

- **It is where the filter starts, not a lock.** **Show all** shows it too. Each device keeps
  what was chosen until the card's configuration changes or someone presses the
  [reset button](#resetting-the-card), and then the profile starts hidden again.
- **The filter has to list the profile.** With `show_in_legend: false`, `legend: false` or no
  toolbar, it does nothing, since nothing could show the profile again.
- **In the visual editor** it is the **Hidden by Default** switch on the profile's page, under
  **Calendar Filter & Lane**, after **Show in Calendar Filter** and offered while that is on.

::: details More About Starting Hidden

- The filter button carries no dot for it, since nobody hid it on this device. The reset button
  appears only once a device shows it, or hides another.
- A card with `hide_when_empty` stays while it starts a profile hidden, so the filter that shows
  it stays in reach.
- While the card is being edited, it shows like every other profile.

:::

## 📱 What Each Device Remembers

What someone chooses on the card, the layout and
[how it is drawn](#choosing-how-a-layout-is-drawn), what the filter hides, Only and the
[to-do sidebar](/features/todos#the-sidebar), is remembered in that browser. Other devices don't
see it, and your YAML never changes. What a search opens to show its result, the To-dos view or the
sidebar for example, is not a choice: the next time, the card starts where it did.

**Editing the card keeps these choices.** Give the card a new title, add a calendar or change a
color, and the wall tablet still shows the layout someone picked on it. Only a choice about the
very setting you change starts over, on every device:

| When you change                                                | This starts over                             |
| -------------------------------------------------------------- | -------------------------------------------- |
| `view`                                                         | the layout picked                            |
| a layout's `mode`                                              | the mode picked for that layout              |
| its days, `days_to_show`, or `month → weeks → count`           | the number asked for there                   |
| `time_grid → lanes`                                            | Lanes turned on or off in Grid               |
| A profile's `lane`                                             | Whether that profile has a lane of its own   |
| `agenda → list → columns`                                      | List in Columns turned on or off             |
| a profile's [`hidden_by_default`](#starting-a-calendar-hidden) | whether that profile is hidden, no other one |
| `todos → sidebar`                                              | the sidebar open or closed                   |
| `todos → sidebar_mode`                                         | Today or Lists                               |
| `todos → sidebar_width`                                        | the sidebar's width                          |
| `todos → default_sort`                                         | each list's order                            |

[Full size](/features/actions#opening-the-card-full-size) remembers a layout of its own, beside the
card's. What is chosen there answers the same way to what you set under `overlay`. A layout picked
on a card narrow enough to start as
[`narrow`](#starting-another-way-on-a-narrow-card) says answers to that start and not to `view`.

A calendar hidden by itself, inside its profile, stays hidden when you move it to another profile. A
choice also goes when what it is about leaves the card, such as a profile you remove. Take an edit
back within a day, and what it cleared is there again. To bring one device back to how the card is set up, use the [reset button](#resetting-the-card).

::: details When a Device Starts Over

- **When the card can't tell which card you edited.** Home Assistant doesn't say, so the card
  recognizes it by what stayed the same. Where two cards on a dashboard are nearly alike, or you
  replace most of a card at once, it starts over rather than give one card the other's choices. A
  card saved in v8's visual editor has a `card_id` that settles it, unless another card on the
  dashboard has the same one, as a duplicate does. You can change a duplicate's in YAML. Two cards
  that are the same in everything else share their choices, whatever their ids say.
- **On another dashboard.** A card you copy or move to a dashboard is a new card there, unless its
  configuration is exactly the same.
- **On a dashboard Home Assistant or a template puts together**, such as a generated view or a card
  inside a template card. Any edit starts such a card over.
- **On a device that comes from v7.2 or older** and hadn't shown the dashboard with v8 when you
  edited the card. One that has shown it with v7.3 keeps its choices, and every device does from its
  first visit with v8 on.

:::

## ↩️ Resetting the Card

The reset button undoes, in one press, every choice made on this device. It is for a card
several people share, such as a wall tablet, where a week someone paged to or a calendar someone
hid would otherwise stay for whoever walks up next. It is off unless you turn it on:

```yaml
type: custom:calendar-card-pro
title: Family
config_version: 7
profiles:
  - name: Anna
    calendars:
      - calendar.anna
  - name: Ben
    calendars:
      - calendar.ben
toolbar:
  show: true
  reset: true
```

On a card only you use, leave it off: a layout you pick on the layout switcher is your preference
for that device, and the button would otherwise keep offering to undo it.

One press brings back all of these at once:

- **The days the card opens with,** clearing any Wide Month date mark, as the home button does.
- **The configured `view`,** from a layout the [layout switcher](#switching-between-layouts)
  picked. Where the card is too narrow for it, List stands in for it, as it always does.
- **The modes, days, lanes and columns** picked in [the mode menu](#choosing-how-a-layout-is-drawn).
- **Every calendar,** from any the [calendar filter](#showing-hiding-calendars) hid, except one
  that [starts hidden](#starting-a-calendar-hidden), which is hidden again.
- **A compact card collapsed,** after a tap or hold with the
  [`expand` action](/features/actions#expandable-calendar-card) opened it.
- **The default [sidebar width](/features/todos#sidebar-width),** even if the card is too narrow
  to show the sidebar or rail when you press Reset.

The button, a U-turn arrow, is hidden while the card already shows how it is set up, or only
dimmed where it is the top row's only control, and appears the moment something is changed, so
a glance at the card says whether someone left it on a choice of their own. It is drawn only on a card with something it could undo: the date
navigation, the layout switcher, the calendar filter, or an `expand` action.

The card never goes back by itself, except where you ask for it with
[`idle_return`](#returning-to-the-start-by-itself). A layout and hidden calendars stay until someone presses the
button, also when [the card is edited](#what-each-device-remembers), and a page until then, an edit
or a reload. A press forgets what the device
remembered, its layout and its hidden calendars, on that device only, and loads nothing again
unless the card's own days are due for a refresh anyway.

The same reset can run from a tap or a hold on the card, with or without the button, through the
[`reset` action](/features/actions#resetting-from-a-tap-or-hold).

::: warning Its Name Needs Home Assistant 2026.2
The button takes its name from Home Assistant, which has had a word for "Reset" since 2026.2.
On an older version it is the same icon without a tooltip, and screen readers hear it in
English. Nothing else in the toolbar changes.
:::

::: details More About Reset

- A layout picked on the switcher counts even where the card is too narrow for it and draws the
  same list the configured layout would: the switcher marks the pick, and a press moves the mark
  back to the configured layout.
- Another card with the same configuration shows its calendars as configured again at once, as
  it does after a press on the filter, including one open in another tab of the same browser. Its layout stays
  until that card is reset or reloaded.

:::

::: tip Nothing Resets While You Edit
In the card editor's preview, and on a dashboard in edit mode, the button is hidden and does
nothing. What each device remembers is kept for when editing ends.
:::

## 🏠 Returning to the Start by Itself

A wall tablet can go back to how you set it up once nobody has touched the card for a while, so
whoever comes next finds today, in the layout you chose, with everybody shown. Name the minutes and
the devices it is for:

```yaml
type: custom:calendar-card-pro
title: Family
entities:
  - calendar.family
toolbar:
  show: true
idle_return:
  minutes: 5
  devices: all
```

In the visual editor, it is **Return to Start** on the **Taps & Refresh** page.

::: warning Name Your Devices
`devices: all` includes the phones that show this card. Without `devices`, nothing goes back anywhere.
:::

| Option                  | Type                     | Default                    | Description                                                                   |
| ----------------------- | ------------------------ | -------------------------- | ----------------------------------------------------------------------------- |
| `idle_return → minutes` | number                   | -                          | Whole minutes without a touch, at least 1. Without it, nothing goes back      |
| `idle_return → to`      | string or list           | `[view, today, calendars]` | What goes back: any of `view`, `today` and `calendars`                        |
| `idle_return → devices` | `all` or conditions list | -                          | Every device, or those that meet all of the conditions. Without it, no device |

- **`view`** brings back the layout, how it is drawn, the days or weeks it shows, the lanes and
  columns, and the sidebar as they start. It closes an opened day and folds a compact card. What was
  chosen in [full size](#opening-the-card-full-size) goes too.
- **`today`** goes back to the days the card opens with, as the home button does, and scrolls the card
  to its start.
- **`calendars`** shows the calendars as you set them up, those that
  [start hidden](#starting-a-calendar-hidden) hidden again.
- **A reload does the same,** on these devices alone. It is how people often clear a shared screen.

To name only the wall, give it a Home Assistant login of its own and write a condition. `devices` takes
Home Assistant's conditions, as a [profile's `visibility`](/features/people#who-sees-a-profile) does,
and a device has to meet all of them:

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

A user means every device signed in as that user, a phone too, so the second condition narrows it to
large screens.

::: details When It Waits

- **While somebody is there:** a finger on the screen, the keyboard's focus, or text typed and not
  saved, for as long as it stands there. That holds in the card and in anything it opened.
- **While something is open:** an event's details, a day, a menu or full size. After three times the
  minutes, and 15 at least, it is closed first, a search with its words too.
- **While the dashboard is being edited,** and in the card editor's preview.
- **Until Home Assistant has answered** a condition only it can judge, such as a template. An answer that
  comes after a reload has drawn the card counts the next time.

:::

::: details What Stays

- The sidebar's width, the order of a list and whether the + adds an event or a to-do. The
  [reset button](#resetting-the-card) clears those as well.
- Everything on devices you didn't name, and on other cards.

:::

## 🔘 Your Own Buttons

The toolbar can carry buttons of your own, each an icon and an action, at the start of the top
row after the add button, in the order you write them. Here, a way back to the page you came
from, and one to the main dashboard:

```yaml
type: custom:calendar-card-pro
title: Family
config_version: 7
profiles:
  - name: Anna
    calendars:
      - calendar.anna
  - name: Ben
    calendars:
      - calendar.ben
toolbar:
  show: true
  buttons:
    - icon: mdi:arrow-left
      name: Back
      tap_action:
        action: back
    - icon: mdi:view-dashboard-outline
      name: Main dashboard
      tap_action:
        action: navigate
        navigation_path: /lovelace/0
```

A press runs the button's `tap_action`, as a tap on the card runs the card's: any of
[Home Assistant's actions](/features/actions#available-actions), or one of the card's own,
`back`, `refresh`, `add-event`, `reset`, `overlay` or `expand`. `add-event` opens the
[event popover](/features/actions#the-event-popover) right under the button, and `overlay`
[opens the card full size](/features/actions#opening-the-card-full-size), where the button is
left out. For `toggle` and
`more-info`, `entity` names what the button acts on; without one it is the card's first
calendar. A button with no action, or with `none`, is drawn and does nothing, and buttons answer
a tap only, not a hold.

Give each button a `name`. It is the button's tooltip and what screen readers announce. Without
one, a button running `back`, `refresh`, `add-event` or `reset` takes Home Assistant's own word
for it, as the toolbar's own buttons do, and one running `overlay` is called Open full size, in
the card's language; any other is named after its icon,
"view dashboard outline", for screen readers alone. An entry with no `icon`, or with a field of
the wrong kind, is left out.

`back` goes back to the page you came from, as the arrow in Home Assistant's own header does.
Where there is none, as in a new tab, a bookmark or the first page a wall tablet shows, it shows
the page its `navigation_path` names instead, or else the first view of this dashboard; see
[Going Back From a Tap or Hold](/features/actions#going-back-from-a-tap-or-hold). In a language
read right to left the top row is mirrored, and an icon is drawn as you chose it, so pick
`mdi:arrow-right` for a back button there.

On a narrow card your buttons, and then the add button, move into a menu button, three dots, and
come back into the row as the card widens.

In the [visual editor](/features/editor#pages-back), the buttons are on the **Card & Header**
page under **Your Own Buttons** while the toolbar is shown, a row for each with **Move Up**,
**Move Down**, **Remove** and a handle to drag it into place. Each row holds **Icon**, **Name**,
**Entity** and **Tap Action**. **Add Button**, after the last, adds one with the
`mdi:gesture-tap-button` icon for you to change, and **Tap Action** offers the card's own actions
first, **Go Back** among them. The editor has no field for `back`'s `navigation_path`; write that
in YAML.

::: details Buttons on Narrow Cards

- The top row gives way in a fixed order: the layout switcher's words become pictograms first, then
  controls move into the menu, your last button first, and last the switcher folds into one
  button.
- The calendar filter's button stays at any width, and so does every control before it, so the
  narrowest top row is those buttons and the menu button, the folded switcher, and the controls at
  the row's end. Where the [to-do sidebar's](/features/todos#the-sidebar) button leads the row, the
  control after it stays too.
- Reset, refresh, search and the full-size button never move into the menu. A card too narrow
  even for the narrowest top row, under 314px with reset, refresh and search, puts them on a line
  of their own.
- The menu lists what it holds in the order the row draws it, each with its icon and its name in
  words, and a press runs it and closes the menu. The add button there opens the new event under
  the menu button.
- Focus follows a control as it moves: a control that folds while it has focus hands it to the
  menu button, and the menu button, as the card widens and its controls come back, hands it to the
  first control the menu held.

:::

::: tip Nothing Runs While You Edit
In the card editor's preview, and on a dashboard in edit mode, your buttons are drawn, folded as
they would be on the dashboard, and do nothing.
:::

## 🔎 Searching the Card

The search button finds the card's events a year back and a year ahead, by what they are called,
where they are and what they say, and on a card with to-do lists [its to-dos](/features/todos#searching-to-dos)
too. It is on whenever the toolbar is, beside the
[date navigation](#paging-through-dates) it needs to open a result's day.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_search.mp4#t=0.001" width="800" height="794" loop muted playsinline controls preload="auto" aria-label="A tap on the magnifier opens the search field; zoo is typed, the matching events are listed by month, and a tap on the January result turns the card to that week and rings the event"></video><br>

Type, and the matches are listed under the field by month. A pick turns the card to that day and rings the event. The ✕ in the field clears what you typed and keeps the cursor there, and Close beside the field, or Escape, closes the search.

`search: false` takes the magnifier away, and so does `navigation: false`, but on a card of
[to-do lists](/features/todos#searching-to-dos) alone, which pages nothing:

```yaml
type: custom:calendar-card-pro
title: Family
config_version: 7
profiles:
  - name: Anna
    calendars:
      - calendar.anna
  - name: Ben
    calendars:
      - calendar.ben
toolbar:
  show: true
  search: false
```

- **Typing** lists the events whose title, location or description hold what you typed, whatever
  the case and the accents: "zurich" finds "Zürich". Upcoming events come first, soonest first,
  then the past, most recent first and dimmed, each grouped under its month. At most 200 are
  listed, the past's oldest left out first.
- **Picking an event,** with a press, or with the arrow keys and Enter, pages the card to that day
  in the layout on screen and rings the event in the theme's primary color for two seconds. The
  [home button](#paging-through-dates) brings the card back, as after any page. Where the page leaves
  the event out, past a compact card's limit for example, its [day opens](/features/actions#opening-a-day)
  in the card and the ring is there.
- **To-dos** are found by their title and their notes, among the upcoming events by due date,
  then those without one and those checked off. Picking one closes search and highlights the
  to-do in its list or on its calendar day, or opens its details where the card shows neither. The To-dos view finds the same as a layout, and an
  event picked there returns the card to its layout first. See
  [Searching To-dos](/features/todos#searching-to-dos).
- **Each result shows who it is for,** as its row does: an event's
  [profile avatar](/features/people#avatars-before-a-title) before its title, overlapping with the others
  where `filter_duplicates` merged it from several profiles' calendars, and a to-do's assignees, or
  its list's avatar while nobody is assigned.
- **A search finds only what the card would show** on some page, in the words the card or the
  [event's popover](/features/actions#event-details) would show: a calendar's own filters apply,
  and a calendar hidden with the [calendar filter](#showing-hiding-calendars) stays hidden.

::: warning Changed in v6
A search finds an event's location and description even where `show_location: false` or
`show_description: false` hides them from the rows, because the event's popover still shows
them. Only [`private: true`](/features/core-settings#keeping-a-calendar-private) keeps a
calendar's text out of a search and off the card. See
[Hidden Fields Now Show in the Event Details](/guide/upgrading#hidden-fields-now-show-in-the-event-details).
:::

The first time the panel opens, the card loads two years of every calendar, which can take a
while with CalDAV; see [How Search Loads](/features/performance#how-search-loads). Until a
calendar answers, the search finds the events the card already holds.

::: details What a Search Finds

- **A calendar's own filters apply,** `blocklist`, `allowlist`, `days_of_week`, `event_type` and
  the rest.
- **`filter_duplicates` lists an event two calendars share once,** as the card draws it. Where
  a calendar's `days_of_week` leaves it out of some of a multi-day event's days, the days it
  shares are listed apart, with every location `merge_locations` draws there and every calendar,
  and picking that result opens the first of them.
- **A title is searched as `replace_pattern` rewrites it,** and the location and the description
  as the event's popover shows them, the text replacement applied: in full, with the country
  `remove_location_country` takes off the rows, and even where the rows leave them out, with
  `show_location` or `show_description` off, in [Month](/features/month-view#options-that-do-nothing-in-month-view),
  which draws no description, and in the grid, which draws no location unless its `time_grid`
  block turns `show_location` on. A match the result does not draw is found but not marked.
- **A [private calendar's](/features/core-settings#keeping-a-calendar-private) events read
  Private,** in the popover as on the card, so their own words are never found.
- **The layout on screen decides which days and events are drawn,** since a pick turns the card to
  the first day the layout draws the event, even if it started on an earlier day. In the
  [grid](/features/grid-view#choosing-the-hours-the-card-shows) a timed event is not found if
  none of its days overlap the hours from `start_time` to `end_time`.
- **`show_past_events` does not apply.** A search spans its own two years, whatever days the card
  shows.
- **A result** shows its calendar's color, its title, and its day, time and location, with what
  you typed marked. The past is set off from the upcoming events by a thin line.
- **Where the page leaves a picked event out,** its day opens over it: past a compact card's limit,
  in a column the card is too narrow for, on a Saturday a working week leaves out, and for an event
  that has ended on the days the card opens with while `show_past_events` is off. The way back leads
  to the layout, on that day's page. The [Day Panel](/features/month-view#the-day-panel) shows it
  instead where it waits behind a "+N more", and where the page leaves it out on a card too low for a
  day. A pick closes the panel and lines the card up with its pages as the date picker does.
- Press a key, click or page elsewhere before the result's day has loaded, and nothing opens or is
  ringed. Where its calendar fails to load, the line that names it has a **Retry**, with focus on it.

:::

::: details Loading, Languages & Screen Readers

- Google Calendar may leave out one-off events more than about 90 days old; see
  [How Search Loads](/features/performance#how-search-loads).
- If the calendars take more than a second to answer, a small spinner stands in the field in
  place of the magnifier until they have. A calendar that cannot be loaded is named under the
  results, its events left out, and is asked again the next time the panel opens.
- On a card in Turkish, "ikea" finds "IKEA" although Turkish writes its lower case "ıkea".
- Once you stop typing, a screen reader hears how many results there are in all. After a pick,
  focus moves to the event where a tap on it does something, and stays on the magnifier where it
  does not. With reduced motion turned on, the ring does not fade out and the spinner in the field
  stands still.
- Every word the panel shows is Home Assistant's own, in its language, whatever the card's
  `language` says. On a phone the panel is a
  sheet from the bottom of the screen, and while you type it stands on the on-screen keyboard,
  the field and the results above the keys. Where it hangs from the magnifier, it stays under it while the keyboard is up, its results scrolling in the room the keys leave; held sideways, with too little room for that, it moves up out of the keyboard's way. On a page zoomed in with two fingers it opens inside
  the part you see.

:::

::: tip Nothing Searches While You Edit
In the card editor's preview, and on a dashboard in edit mode, the magnifier is drawn and does
nothing.
:::

## 🖥️ Opening the Card Full Size

`overlay: true` adds a button at the end of the top row that opens the card full size over the
dashboard, as the [`overlay` action](/features/actions#opening-the-card-full-size) does from a tap
or a hold. It is off until you turn it on.

```yaml
type: custom:calendar-card-pro
title: Family
view: list
config_version: 7
profiles:
  - name: Anna
    calendars:
      - calendar.anna
  - name: Ben
    calendars:
      - calendar.ben
toolbar:
  show: true
  overlay: true
```

- The full-size card opens in Grid on a week, where the card is, unless the card's `overlay`
  option says otherwise; see [Opening the Card Full Size](/features/actions#opening-the-card-full-size).
- When Full Size opens in the same layout after a date picker choice, it keeps the current page.
  In Month it keeps the chosen day marked as well.
- Its toolbar draws date navigation and the layout switcher whatever the card's toolbar says, and
  takes every other control from the card's toolbar, so a control the card turns off is off
  there too. Set one under `overlay → toolbar` to draw it full size alone:

  ```yaml
  toolbar:
    show: true
    overlay: true
    search: false
  overlay:
    toolbar:
      search: true
  ```

- In the full-size card, Close takes the button's place.
- Its tooltip, and what screen readers announce, is "Open full size", in the card's language.
- In the [visual editor](/features/editor) it is **Open Full Size** among the toolbar's controls,
  and what it opens with, its toolbar's controls included, is on the overview's
  [**Full-Size Settings**](/features/editor#full-size-settings) page.

::: tip Nothing Opens While You Edit
In the card editor's preview, and on a dashboard in edit mode, the button is drawn and does
nothing.
:::

## 👆 Larger Arrows & Chips

For a touch screen, `size: large` draws the arrows, the home button and the calendar chips beside
the month nearly as large as the buttons in the top row, so a finger finds them easily. They are
spaced as those buttons are, and their icons are drawn with the same lines.

```yaml
type: custom:calendar-card-pro
title: Family
config_version: 7
profiles:
  - name: Anna
    calendars:
      - calendar.anna
  - name: Ben
    calendars:
      - calendar.ben
toolbar:
  show: true
  legend: chips
  size: large
```

- The top row, the month and the filter's menu keep their size.
- Larger chips need more room, so on a narrower card they scroll and fold into the
  [filter's button](#showing-hiding-calendars) sooner, and the month takes its short form sooner
  beside the larger arrows.
- The size belongs to the card, so a phone showing the same dashboard draws them large too.
- In the [visual editor](/features/editor) it is **Arrow & Chip Size** under Toolbar, where the
  usual size is called Small.

**→ [Header in the configuration reference](/reference/configuration#header)** — every toolbar option.
