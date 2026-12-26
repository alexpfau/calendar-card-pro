# Visual Configuration Editor

Configure the card with Home Assistant's visual editor and see a live preview as you edit. The
editor opens on an overview of the card, edits what most cards need right there, and leads to a
page for everything else.

Picking Calendar Card Pro in Home Assistant's card picker, on its **By card** tab, opens the
editor. To open it again later, edit the dashboard and choose the card's **Edit**. A card added
from the **By entity** tab goes straight onto the dashboard, so open it with **Edit** too. When you
are done, press Home Assistant's **Save**, then **Done** to leave the dashboard's edit mode. If you
have not added a card yet, start with [Usage](/guide/usage).

## 🗺️ The Overview

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_editor_v6.1.png" alt="The visual editor in dark mode beside a live preview of a Family card: a search field with Undo, Redo and Pick From Preview, Profiles with Anna, Ben, Leo and Family, three with faces and Family with its initial, each naming its calendar, an Add button and All Calendars & Lists, Whole Card's three pages, Layouts with List selected over Columns, Grid and Month, then Layout Defaults, Full Size with its Full-Size Settings row, and More with Stored Settings and Start From an Example" width="600"><br>

The overview is the first thing the editor shows. It holds the card's profiles, with their
calendars and lists, the settings the whole card shares, and its layouts, each leading to pages of their own. Top to bottom:

| Part                           | What it does                                                                                                                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Options the Card Ignores**   | Only when the YAML holds [options the card ignores](#options-the-card-ignores) or [removed options](#deprecated-options), as in **Options the Card Ignores: 1 · Old Options: 2**      |
| **Quick Setup**                | On a fresh card, a banner offering [Quick Setup](#quick-setup), which takes focus as the editor opens                                                                                 |
| **Search**, **Undo**, **Redo** | [Search](#search) every setting; [Undo and Redo](#undo-redo) the last change                                                                                                          |
| **⋯ Editor Preferences**       | Show YAML Option Names, at the end of the search row                                                                                                                                  |
| **Profiles**                   | The card's [profiles](#profiles), a row each with its calendars and lists, then Add and All Calendars & Lists                                                                         |
| **Whole Card**                 | The pages whose settings are the same in every layout, a row each saying in one line what the page holds                                                                              |
| **Opening & Switching**        | **Start & Layout Switcher**, [what the card opens in](#where-the-card-opens), and **Full-Size Settings**, what it opens with full size; see [Full-Size Settings](#full-size-settings) |
| **Layouts**                    | Agenda, Grid, Month and Year, a row each with its picture and what the card does with it, then Layout Defaults; see [Options for the Selected View](#options-for-the-selected-view)   |
| **More**                       | [Stored Settings](#stored-settings) and Start From an Example                                                                                                                         |

**Whole Card**'s rows open these pages, each row saying in a line what its page holds:

| Page                           | What it holds                                                                                                                                                                                                                                |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Card & Header**              | The title and the card's background, the toolbar, your own toolbar buttons and Now & Next                                                                                                                                                    |
| **Events, Weather & Language** | The whole card's answers to a first setup's questions: Start Date, Event Type and Hide The Card When Empty, the Weather Entity, then First Day of Week, Time Format and Language; see [Events, Weather & Language](#events-weather-language) |
| **Taps & Refresh**             | What a tap or a hold on the card, a day or an event does, editing and deleting events, when the card goes [back to its start](#return-to-start), and how often it reads its calendars again                                                  |

Agenda is one layout with three ways to draw it: [List](/features/list-view), days one under another,
[Summary](/features/summary-view), a line or two per day, and [Day Cards](/features/column-view), days
side by side. Each layout's page lists six topics, and Layout Defaults the first five, since no forecast
setting has a value for every layout:

| Topic                | What it holds                                                                                                                                                                                |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **How It Opens**     | Its modes and which of them viewers get, how many days or weeks and from when, Grid's hours, and lanes; see [How a Layout Opens](#how-a-layout-opens)                                        |
| **Which Events**     | Duplicates, event order, past events, all-day and multi-day events, empty days and Compact Mode                                                                                              |
| **Days**             | How each day announces itself: its date, week numbers, today and its indicator, past days and weekends, and Grid's and Month's shading                                                       |
| **Event Appearance** | What each event shows, Grid's now line and overlapping events, and how each part looks, Month's day text included                                                                            |
| **Size & Spacing**   | The card's height and spacing, Grid's hour height and hour labels, a list's columns, a compact list's and the narrow month's heights, what each layout draws on a narrow card, and the rules |
| **Weather**          | This layout's forecast in the day header and beside each event, Month's beside its events only, and the weather entity every layout shares                                                   |

[Year](/features/year-view) has one page for all it has. **Calendars in Year** is a checkbox per calendar,
to leave out what fills every week. **Opens In** chooses Planner, Month Columns or Dates, **Viewers Can
Pick** which of them viewers get, **Scroll Through Months** whether the Planner runs on through the years or shows **One Year at a Time**, **Months Side by Side** how many Month Columns shows, and **First
Month** where the year begins. Then come **Trips Stacked per Month** and, for Dates, the countdowns.
A value set in YAML for one mode alone, as under `year: { dates: … }`, is named under its setting, with
a link to it on Stored Settings.

The topics of Agenda, Grid and Month open on what their modes share. To give one mode a value of its own, pick it in
the bar at the top; see [One Mode at a Time](#one-mode-at-a-time).

A tap on
an event opens its details; to change that, choose another action under **Event Tap Action** on
Taps & Refresh.

**Weather** opens with **Weather Entity**, shared by every layout. Choosing one here turns the
forecast on in the layout you are editing, beside its days, or in Month beside its events, and
leaves the other layouts as they are; clearing it removes the forecast from every layout.
Everything else on the page is that layout's own, so Agenda can show the forecast beside events while
Grid shows it in the day header; see [Weather Per Layout](/features/weather#weather-per-layout).

### How a Layout Opens

**How It Opens** is the first topic of Agenda, Grid and Month, and of Layout Defaults, and starts with
**Modes**. On Agenda's, **Opens In** chooses List, Summary or Day Cards, **Viewers Can Pick** which of them the
[mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn) offers, and **Lines per Day** how
many [lines a day takes](/features/summary-view#how-many-lines-a-day-takes) in Summary. On Grid's, **Opens In**
chooses Day or Several Days; see [One Day or Several](/features/grid-view#one-day-or-several).
On Month's, **Opens In** chooses Full Month, Weeks or Day List, **Weeks Shown** is how many
[coming weeks](/features/month-view#the-coming-weeks) Weeks shows, and **Scroll Through
Dates** whether the Day List [beside the month](/features/month-view#the-list-beside-the-month) runs
through every day and Weeks [scroll on](/features/month-view#scrolling-through-the-weeks). **Day List
Under the Month** says the same for the list [under a small month](/features/month-view#reading-on-under-the-month).

A setting the starting mode doesn't read says so under its name, such as "Only in Weeks. Month opens in
Full Month."

The mode a layout opens in always stays checked under Viewers Can Pick, and so does the one a
narrow card opens in, marked **Narrow Start**.

**Date Range** holds Days to Show, and Start Date's choices, which write
the existing `start_date` option. Tomorrow writes `today+1`, Start of Week writes
`start_of_week`, From the Page URL writes `url`, and Relative to Today takes any offset, such as
`today-29` or `url+1`. Month's page offers Today, From the Page URL, A Fixed Date and Relative to
Today. It shows Tomorrow and Start of Week as Today, since
Month opens today's month for them, and names what the other layouts start on instead.

**Hours**, on Grid's, are its first and last hour. **Calendars Side by Side** turns
[lanes](/features/lanes) on with **Calendar Lanes**; under it, Grid's **Viewers Can Turn Lanes On & Off**
says whether viewers can switch them in the menu beside the date.

### Events, Weather & Language

**Events, Weather & Language**, under **Whole Card**, holds the settings a first setup asks about
that have one value for the whole card: **Start Date**, **Event Type** and **Hide The Card When
Empty** under Which Events, the **Weather Entity** under Forecast, and **First Day of Week**,
**Time Format** and **Language** under Format & Language.

The layouts' topics name all but Language too, each in its place. Start Date sits editable beside
Days to Show, and the Weather Entity on each layout's Weather, where choosing it turns that
layout's forecast on. Event Type and Hide The Card When Empty on Which Events, First Day of Week on
Days and Time Format on Event Appearance show as a row with their value and **Whole Card · Events,
Weather & Language**, which opens the setting here; **Back to** and the topic's name, under the
header there, returns to the row.

Under Start Date, **Days to show, per layout** links to Days to Show in each layout the card can
show that counts days, since each layout keeps a count of its own. **Show the forecast in** links
to each layout's Weather, where the forecast is turned on, since choosing the entity here turns
none on. With no entity chosen yet, each link opens that layout's Weather Entity, where choosing
one turns that layout's forecast on.

A card of to-do lists alone loads no events, so Start Date, Event Type and the Forecast wait for a
calendar there, and so do the presses on days and events, the event locks and Refresh on Taps &
Refresh, and Full-Size Settings' Layout and Days To Show: a line under each heading names what
waits. Format & Language stays, since the to-dos' dates and times are written in it.

The **⋯** menu at the end of the search row holds **Show YAML Option Names**, remembered in this
browser for every card, with a box that is checked while it is on. It shows each setting's YAML
option name beside its label, and the YAML path in search results and in Stored Settings,
which helps when you move between the editor and YAML. The **⋯** button opens and closes the
menu, Down Arrow opens it from the button, and Escape closes it.

### Full-Size Settings

**Full-Size Settings**, under **Full Size** between Layouts and More, holds what the card opens
with when the [`overlay` action](/features/actions#opening-the-card-full-size) or the toolbar's
Open Full Size button opens it over the dashboard.

The page starts with **Layout**: Agenda, Grid, Month or Year. Under it, **Opens In** and **Viewers Can
Pick** choose the mode full size opens in and the ones its switcher offers for that layout. Left at
**Same as on the Card**, it opens as the card's own layout page says. **Days To Show** comes next,
which Agenda and Grid read: where full size opens in Month or Year, it is folded and says **Only in Agenda
and Grid**, and it is left out where the full-size switcher offers neither. Then **Size**, Panel or Whole Screen, then **Toolbar**: Show Toolbar, the toolbar's controls as chips, the Sidebar Button among
them on a card with lists, with their lines and Arrow & Chip Size, as Card & Header draws the
card's own, which write `toolbar` under `overlay`. Open Full Size is not among them, since the
full-size card draws Close in its place. So a small card with a lean toolbar can open a full-size
view with search, the calendar filter and adding events, and its own toolbar stays as it is.

On a card with lists and a calendar, a **To-dos View** row under the toolbar names where the card
offers its To-dos view, **Offered On** on the [To-dos page](#the-to-dos-page), and opens it there.
It is the card's setting rather than full size's, since Full Size Only takes the view off the card
itself; while it reads Full Size Only, the To-dos box of the full-size layout switcher is what
offers the view.

Each setting says where its value comes from: **Full-Size Default** for what the card opens with
on its own, Grid, seven days, and a toolbar with date navigation and a layout switcher offering
every layout; **From the Card** for what the card's own settings give it, such as a control the
card's toolbar turns off; or **Set for Full Size**, with Reset. A control pressed back to what it
would be anyway is taken out of `overlay`. Opening the page writes nothing. Show Toolbar off
leaves the full-size card its Close button alone.

While the page is open, the preview shows the card as full size opens it, in its layout, with its
days and its toolbar, and changes as you do. A line says **Preview shows the full-size view, as
wide as this dialog. Full size adds Close.** It is as wide as the dialog, so Columns and Grid
draw as many days as fit there, and it leaves out Close. On a card with to-do lists, the preview
has the lists, the To-dos entry and the starting body the full-size card gets from the card
itself, so `overlay` never changes them. Leaving the page shows the card as it opens again. Where
the editor cannot tell which card in the preview you are editing, the preview stays as the
dashboard has it, and the line stays away.

Below them, **Also Set for Full Size** lists whatever else `overlay` holds, set in YAML, each line
with its value and **Remove**, after which the full-size card takes what it would without it, for
most options the card's own. Modes set for a layout full size doesn't open in are there too, such as
**Opens In in Month**. A count
of days `overlay` holds for one layout, as in `overlay: { time_grid: { days_to_show: 3 } }`, is
listed there and named under Days To Show too, as **Grid Has Its Own: 3**. A line the full-size
card never reads says so: a height, **Not in Use: full size fills the overlay**, and on a card with
lists `todos` and `todo_lists`, **Not in Use: to-dos follow the card**, since the full-size card
takes its lists and their settings from the card it opens from.

On Taps & Refresh, while the card's tap or hold opens it full size, a line under Taps leads to the
page and says what the card opens with, such as **Opens full size in Grid, 7 days**. So does one
under the toolbar's controls on Card & Header while Open Full Size is on, and one under To-dos View
on the To-dos page while Offered On reads Full Size Only.

### Return to Start

For a screen several people share. On **Taps & Refresh**, **Return After** is how many minutes nobody
touches the card before it goes back to how you set it up, off until you set it. Two more settings
appear once you do:

- **What Returns**: **View**, **Date** and **Filter**, all three unless you clear one.
- **On Which Devices**: **Every Device** or **Only Some**. Neither is picked for you, and nothing goes
  back until you pick one, since a phone that shows the card would go back too. **Return After** says so
  as well, with a press for **Every Device**. **Only Some** opens
  Home Assistant's own condition editor, or a YAML box where Home Assistant has none, and does nothing
  before it holds a condition.

What each part covers, and when the card waits, is under
[Returning to the Start by Itself](/features/header-toolbar#returning-to-the-start-by-itself).

### Pages & Back

A row opens its page with focus on the page's title. **Back**, at the top and at the foot of
every page, goes up one level: from a layout's topic to that layout's page, from a calendar's or a
list's page to its profile's page, and from every other page to the overview. It lands on the row that opens the page you left, in view and focused, with
the page scrolled as you left it on the way down. Nothing goes deeper than a layout's topic. At
the top, Back and the title share the first row, and **Search Settings**, **Undo**, **Redo** and
**Pick From Preview** sit on the row under it, at every width.

**Reset This Page**, at the foot of a page where something is set, takes every setting of the page back in
one step and says how many, as in **Reset This Page (3 Settings)**. On a layout's topic it takes what
all of its modes share, or what the one mode in the bar has of its own. A setting another page is home
to stays, as Start Date does on How It Opens, and so do your own toolbar buttons. **Undo** brings all of
it back.

- A page you reached another way than by its row says how to return under its header:
  **Return to Results** after a search result, and **Back to** and the page's name after a link
  from another page, Pick From Preview or Undo of a step taken there. Back still goes up.
- **Escape** closes whatever the editor has open first, such as a setting's state menu or a row's
  actions, then goes Back. On the overview it clears a search, and only then lets Home Assistant
  close the dialog. A picker Home Assistant opened keeps its own Escape.
- **Which Events** and **Days** link to each other: whether past events show is one, and
  how the dates of past days look is the other.
- The editor adds nothing to the browser's history, so the browser's Back closes the dialog as
  it does for any card.
- The line under a setting says only what its name does not: a default, a format, or how it
  works with another setting. **Documentation**, at the foot of a page that holds settings, opens
  the part of this site that covers them in full, in a new tab. A layout's own page and Layout
  Defaults, which only list their topics, have none.

## 🪄 Quick Setup

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_quick_setup_v6.png" alt="Home Assistant's card editor with Quick Setup open on Starting Point, Family Hub picked among a Simple Agenda and five Example Stories, and the preview already drawing the Family Hub's grid of three days with its toolbar and each person's initial on their events" width="600"><br>

**Quick Setup** starts a card from a [Simple Agenda](/guide/usage#your-first-card) or one of the
[Example Stories](/reference/examples) and asks only
what a story cannot know about your home: the title, your calendars or who uses the card, which layouts the card opens
in, your weather and how the card should answer a tap. Use it on a new card to get a finished-looking one in a few steps, or
on an existing card to try a different look without retyping anything.

Quick Setup offers eight starting points: a Simple Agenda and seven of the stories. Pick one and the
preview draws it at once, on your own calendars as soon as you name them.

A fresh card offers Quick Setup in a banner at the top of the overview. A card that already holds
options of its own, such as one from the card picker's **By entity** tab or one pasted from these
docs, shows no banner: use **Start From an Example** under **More**, which every card has.
Starting from Birthdays & Holidays on two calendars writes this:

```yaml
type: custom:calendar-card-pro
config_version: 8
title: Coming Up
days_to_show: 60
show_countdown: true
countdown_exact_days: true
show_single_allday_time: false
show_month: false
month_separator_width: 1px
day_spacing: 4px
event_gap: 4px
vertical_line_width: 4px
tap_action:
  action: overlay
toolbar:
  show: true
  legend: false
  add_event: false
  refresh: false
  view_switcher: false
overlay:
  view: month
profiles:
  - id: birthdays
    color: '#f06292'
    calendars:
      - entity: calendar.birthdays
        show_avatar: false
  - id: holidays
    color: '#26a69a'
    calendars:
      - entity: calendar.holidays
        show_avatar: false
agenda:
  list:
    columns: auto
    month_separator_label: true
```

| Step                    | What it asks                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Starting Point**      | [Simple Agenda](/guide/usage#your-first-card), [Family Hub](/guide/family-calendar), [Team & To-dos](/guide/coffee-shop), [Year on the Wall](/guide/year-on-the-wall), [Small Card, Big Picture](/guide/small-card-big-picture), [Compact Phone Agenda](/guide/now-and-next), [Birthdays & Holidays](/guide/birthdays-and-holidays) or [House Log](/guide/house-log) |
| **Who Uses This Card?** | For Family Hub and Team & To-dos: the card's title, then each person or shared space with their calendars and to-do lists; at least one calendar in all                                                                                                                                                                                                              |
| **Title & Calendars**   | For the other examples: the card's title, and its calendars; at least one                                                                                                                                                                                                                                                                                            |
| **Layouts & Toolbar**   | What the card opens in where it is wide, and what it opens in where it is narrow, such as on a phone; whether to show the toolbar, and which layouts its layout switcher offers                                                                                                                                                                                      |
| **Shared Screen**       | For Family Hub, Team & To-dos and Year on the Wall only: when the card goes back to its start, and on which devices. The first two also ask whether two lines say what is on now, and whether viewers may change Grid's lanes                                                                                                                                        |
| **Weather**             | A weather entity, or none                                                                                                                                                                                                                                                                                                                                            |
| **Taps**                | Whether pressing an event opens it, and what pressing a day does: Open Day, Open Day Panel or Add Event                                                                                                                                                                                                                                                              |
| **Review**              | Every answer under the page of the editor where you change it later, each setting Apply replaces, everything else the example writes, and the whole card as YAML, then **Apply**                                                                                                                                                                                     |

- **People in Home Assistant take one press.** **Add Anna** links her profile to her Home Assistant
  person, and brings a calendar and a to-do list only where they carry exactly her name, so a calendar such as
  "Anna Work" never lands on a shared screen by itself. The step says what came along. **Add Someone Else** is for everybody else: type a
  name, and leave the calendars empty for a child who has none.
- **What belongs to nobody goes in one shared space.** Trash collection and school holidays under
  **Household**, or a team's bookings and to-dos under **Team**, take one color, one chip and one lane.
  Two who belong together can share a lane too: open one and choose the other under **Lane**.
- **One calendar for several people is drawn once for each of them.** **Each Shows Only What Names Them**
  gives each only the events with their name in the title, as a shift schedule needs. It starts on in Team &
  To-dos and off in Family Hub, because an event that names nobody is then not shown. It writes
  [`allowlist`](/features/filtering#filtering-by-event-name) for each, with the name as it is at that
  moment: after renaming someone in Home Assistant, change **Only Show Events Containing** on their calendar
  too. A calendar with filters of your own is not asked about and keeps them.
- **Wide and narrow cards can open in different layouts**, such as a week in Grid on the wall tablet
  and a list on the phone. **Narrow Cards Open In** starts at **Same as Wide Cards**, and a card is
  narrow below 600 px of its own width; [Start & Layout Switcher](#where-the-card-opens) moves that
  line.
- **The preview has one width, so a line over the step says which start it shows.** Where the two
  differ, that line is a switch: press **Wide Cards** or **Narrow Cards** to see either.
- **A card that opens in a year** is asked which calendars the year shows, to leave out what fills every
  week. [Year on the Wall](/guide/year-on-the-wall) also asks how the screen hangs, for rows or columns
  of months, and whether the year begins with this month or in January.
- **Family Hub set to open in List is read in order**: its seven days run on from column to column, in
  place of a column for each person. Day Cards compares the days side by side.
- **Return After brings a shared screen back to its start**, in whole minutes. **Which Devices Go
  Back?** then asks for **Every Device**, phones included, or **Only the Ones You Name**. You name them
  after **Apply**, by Home Assistant user or screen size, under **On Which Devices** on the Taps &
  Refresh page, and until then none goes back. See
  [Returning to the Start by Itself](/features/header-toolbar#returning-to-the-start-by-itself).
- **A day opens when you press it**, unless you choose otherwise. With **Add Event**, a press on an
  empty part of the day adds one, and its date still opens the day. An example whose card opens full
  size or expands on a tap also offers **Same as Pressing the Card**, and starts there.
- **The preview follows every answer, and nothing changes until Apply.** **Exit Quick Setup** leaves
  the card exactly as it was, and after **Apply**, one **Undo** does.
- **Apply sets the card up in the editor, and does not save it.** Press Home Assistant's **Save**
  after it, then **Done** to leave the dashboard's edit mode. Until **Apply**, only the preview
  shows your answers: Home Assistant's code editor shows the card as it was, and **Save** keeps
  that, for a card in a stack or grid card too.
- **The story replaces the card's look**: its layout, spacing, toolbar settings and actions, and
  every other setting the steps do not ask about. On a card with settings, the review names each one it
  replaces, with its value now and after, such as "Days To Show: 7 → 3". None of them is folded away.
- **The review says where everything lives.** Its headings are pages, such as "Whole Card › Card &
  Header", so a change a week later needs one page rather than Quick Setup again. It lists only the
  layouts someone can get to on the card, and every layout its layout switcher offers. **Everything Else
  Apply Writes** lists the example's other settings the same way, and **The Whole Card as YAML** is
  exactly what Apply writes, to read or copy.
- **What a narrow card opens in stays your card's** until you change it on the Layouts step, as its
  title, calendars and weather do.
- **Lines in your YAML that no page of the editor shows stay**, on the card and under `overlay:`, such
  as `agenda → summary` or an option the editor doesn't know.
- **Whether events can be changed is not part of the look.** **Allow Editing Events** and **Allow
  Deleting Events** keep your card's values, including any set for full size, so a shared screen
  that cannot delete events still cannot after **Apply**.
- **Your calendars keep their own settings and their profiles.** A calendar new to the card gets a
  profile of its own, after the others, and one you take off and pick again gets its profile back.
  A calendar without a color takes the story's next color, until the story runs out of colors: on
  its profile where it is the profile's only calendar, else on the calendar itself. The calendars
  step and the review draw each color beside its calendar. Where the example asks who uses the card, each
  profile without a chosen color takes the next one, and a calendar or list you move to someone else keeps
  its settings, **Private** included.
- **A calendar the card has already is no more open in a second place.** Given to one more person, it stays as
  private and as filtered as in [a place it has already](/features/people#one-calendar-in-two-profiles), and
  the row and the review say so, such as "Shifts (private, as under Anna)". Where only some viewers see Anna,
  a note says that more of them see the calendar now.
- **The people stay when you pick another example.** One that asks for calendars alone says who is still on the
  card, such as "Still on this card: Anna and Ben", whether they were there before or you just added them.
- **Taking someone off is not final until Apply.** **Add Anna** brings her back as she was just before, with
  her color, her avatar, who sees her, her lane and the to-dos assigned to her. A to-do list or a lane somebody
  was given since stays as it is.
- **The weather step starts from your card's weather entity.** Without one, a story that shows
  weather picks your home's weather entity when you have exactly one. A year draws no forecast, so on a
  card that opens in one the other layouts show it, and the step says so.
- **Home Assistant's own settings for the card stay**, such as its size on the dashboard.

::: details When Quick Setup Behaves Differently

- Not every story is offered. [Bin Day](/guide/bin-day) and
  [Hallway Agenda](/guide/one-calendar-many-purposes) sort events by words in their titles and
  descriptions, which no question can guess for your calendars; copy them from their pages.
- A story's names and labels for each calendar are not carried over: they belong to the
  story's family.
- On a card from before profiles, the `show_avatar: false` the card's upgrade gave each calendar
  to keep its old look is left behind, so in a story of several profiles each one draws its
  initials or picture before its events. A card already saved with `profiles:` keeps the line
  where it is written.
- A calendar listed more than once keeps every one of its entries, each under its profile, and
  the profiles keep their order, whatever order you pick the calendars in.
- A profile whose calendars you all take off stays where it holds a list, where the card has lists
  and so could still assign it a to-do, or where it has settings of its own beside its color;
  otherwise it goes with them. Where the example asks who uses the card, only **Remove** takes one off.
- Changing the card's YAML while Quick Setup is open closes it, keeping your YAML.
- In a stack or grid card's editor, the preview draws your answers on the card you are editing and
  leaves the others alone. Where it cannot tell for certain which card that is, the preview stays as
  it was: the review still says what will change, and **Apply** still sets up the card you are
  editing. That can happen in custom container cards, and between two cards that share one YAML
  anchor you have just written in the code editor. The same goes for Split This Calendar.
- The preview runs no taps, so it never opens the card full size. The review names what full
  size opens with instead; try it on the dashboard once saved.
- A new card from **By card** starts with a three-day List, the toolbar, and up to three
  color-coded calendars with current or upcoming events. If none report an event in that
  window, the picker suggests one available calendar. Use **Change Calendar** or **Change
  Calendars** under **Profiles** to make your own choices, or **Start From an Example**
  to start without the suggested calendars.
  Saving without editing may leave `_ccp_picker_calendar` in the YAML. It records which
  calendars the picker suggested. Removing it does not change the card, but Quick Setup
  then treats those calendars as your choices. It also keeps them selected if you add
  `todo_lists` or `todos` in YAML, even if the marker is still there.

:::

## 🚪 Where the Card Opens

**Start & Layout Switcher**, under **Opening & Switching** on the overview, holds what the card opens in
and which layouts people can switch to. Its row says both in words, such as **Opens in Agenda (Day
Cards), narrow cards in Month (Day List) · 4 layouts in the switcher**.

- **Wide Cards** is **Starting Layout**, which writes the existing `view` option. Which mode that layout
  opens in is set with the modes viewers can pick, and the link under the list goes there.
- **Narrow Cards** is what a phone or a narrow dashboard column gets instead, if anything: a layout, its
  mode, and how narrow counts as narrow. See
  [Starting Another Way on a Narrow Card](/features/header-toolbar#starting-another-way-on-a-narrow-card).
- **Layout Switcher** has a checkbox per layout, under **Layouts in Switcher**. The layout the card opens
  in stays checked. Picking a start the switcher did not offer adds it there, and a line names the
  layouts it offers now. The switcher itself is turned on and off with the **Layout Switcher** chip on
  Card & Header. A narrow card also offers what it opens in; where that makes its switcher another than
  a wide card's, the page and the layouts' rows say which card offers what.
- **Where the two starts differ, a switch at the top says which one the preview draws:** press **Wide
  Cards** or **Narrow Cards** to see either. It stays in view as you scroll.

## 🧭 Options for the Selected View

Most settings can differ by layout, so a Grid card can keep tighter spacing for the Agenda it falls
back to on a narrow screen. **Layouts**, on the overview, gives each layout a row of its own:

- **A line on the row** says what the card does with the layout: the mode it opens in, whether the card, a
  narrow card or full size starts there, and whether the
  [layout switcher](/features/header-toolbar#switching-between-layouts) leaves it out. Where the card
  opens is set on [Start & Layout Switcher](#where-the-card-opens).
- **The row** opens that layout's page, which
  lists its topics: How It Opens, Which Events, Days, Event Appearance and Size & Spacing. Opening a layout
  never changes the card. Its topics write to its own block, `agenda:`, `time_grid:` or `month:`, and
  leave out the controls, per-calendar ones included, that cannot affect that
  layout. Grid's hours are on its How It Opens, its hour labels and hour height on Size &
  Spacing, its shading on Days and its now line and overlapping events on Event Appearance.
  Month's heights sit on its Size & Spacing, its shading on Days, and the text sizes of its days
  on Event Appearance, beside the sizes its rows take. Month's page names its two forms and the
  two places it lists a day's events once, and every Month page uses the same four names: the
  **Wide Month**, the **Narrow Month**, the **Day List** under or beside the narrow weeks, and the **Day
  Panel** "+N more" opens in either form; see [Month View](/features/month-view).
- **A topic page names its layout** under its title. **Also for: Grid · Month · Layout Defaults**
  opens the same topic in another layout, and **Continue with**, at its foot, opens the
  next topic, then the next layout's How It Opens, through Agenda, Grid and Month in turn.
- **Layout Defaults**, under the rows, is what a layout uses where it has no value of its own: the
  top level of the YAML. It offers only the options with a shared meaning. A layout with no value
  of its own uses its own default where it has one, otherwise Layout Defaults, so editing Layout
  Defaults changes only the layouts that inherit that option, never their own choices or
  built-in defaults ([YAML & View Defaults](#yaml-view-defaults)). It has no Weather topic: each
  layout's forecast is its own.
- **Whole-card settings** keep one value for every layout. Those a first setup asks about live on
  Whole Card's pages, and a topic that also concerns one names it by a row that opens it there.
  The detailed ones, such as the day colors and the card's Accent Color, stay on the topics,
  marked **Whole Card**, so a change in one layout is a change in every layout.

In the overview and on Whole Card's pages, the preview starts in the card's configured layout.
Use the card's **Layout** switcher to try another layout without changing your YAML or this
device's dashboard layout. The same width rules apply before and after a switch: Columns and Grid
can show fewer days, or fall back to List, depending on their settings and the preview's width.
Changing the card's configuration returns the preview to the configured start. Paging, event
details, and adding or editing items are unavailable in the preview. The card picker stays static.

A layout-specific page or a line edited in place under [Stored Settings](#stored-settings)
takes over the preview and shows the layout you are editing, even if the dashboard would fall
back at that width. It then draws the fewest days that layout may show, and scrolls them sideways if they
are still too narrow to read. On the dashboard itself, in edit mode as well, the card falls back as
usual. The editor notes when this differs from the starting layout, as in
**Preview shows Grid · The card opens in Month**. The preview hides the switcher if it does not
offer the layout being edited. Layout Defaults previews the configured start until you switch.
Where the editor cannot tell which card in the preview you are editing, the preview stays as the
dashboard has it, and the note stays away. Quick Setup and Split This Calendar keep their own previews. To edit an option only a List
uses, for a card that turns into one where it is narrow, open Agenda. [Search](#search) finds the settings only another layout offers.

Hiding a control does not delete its stored value. For example, these empty-day options remain
available to the List fallback, even though Grid's pages leave out their controls:

```yaml
view: grid
show_empty_days: true
empty_day_text: 'No plans'
empty_day_color: '#607d8b'
```

**→ [Options With No Effect in Grid View](/reference/configuration#options-with-no-effect-in-grid-view)** and
**[Options With No Effect in Column View](/reference/configuration#options-with-no-effect-in-column-view)** — the scoped options.

### One Mode at a Time

Agenda and Month have three modes each and Grid has two, and each mode can look different: a tighter Day
List on the phone, say, beside a roomy Full Month on the wall. The bar at the top of each of their topics says what
an edit changes, and stays in view as you scroll:

**Editing: All of Month · Full Month · Weeks · Day List (1)**

- **All of Agenda, All of Grid or All of Month** changes every mode except one with a value of its own. Such
  a value stands under its setting, as in **Day List: 10px**, and a press on it opens that mode.
- **A mode**, such as Day List, changes that mode alone, and the bar takes the primary color. The
  number beside a mode is how many settings it has of its own on this topic.

In one mode, a setting it takes from elsewhere says where from, such as **8px · From Month**. Change
it, and it reads **Set for Day List**, with a reset that names what comes back: **Reset to 6px, as in
Month**. **Show Only What's Set Here** hides everything else.

The example's Day List has a gap of its own, and the other two modes share the 6px:

```yaml
month:
  event_gap: 6px
  day_list:
    event_gap: 10px
```

::: tip Agenda May Open on List
A card set up in the editor before v8 has what you chose for List and for Day Cards written for each.
Where the card has more settings for the mode it opens in than for all of Agenda, Agenda's topics open
on that mode, so you find your values where you left them. The line under the bar says so.
:::

The preview draws the mode you edit. On a narrow card, Full Month and Weeks give way to the Day List,
and Day Cards can turn into a List; both then use that mode's settings.

::: details Where Else a Mode's Own Values Show

- A layout's own page names the modes with values of their own under **Set for one mode**.
- A setting only some modes use names them, as in **List · Day Cards**. In a mode that doesn't use it,
  it is left out.
- Where a mode draws a setting its own way until you set it, **All of Agenda** says so, as in **Day
  Cards Default: 14px**. A value set for all of Agenda takes over from that.
- [Stored Settings](#stored-settings) lists each under its layout, with **Open in Day List** and
  **Remove**. A line that does nothing in its mode, such as `month → day_list → min_day_width`, is
  listed there only.
- [Search](#search) shows a mode's own value as a result of its own.
- **Pick From Preview** opens the mode that draws the part you pick, if it has settings of its own. A
  small month is the Day List's, also where Full Month or Weeks gave way to it.
- Only what a mode can hold is on its pages. Whole-card settings, and the ones that belong to the whole
  layout, are under **All of Agenda**, **All of Grid** and **All of Month**.
- What only Several Days reads in Grid, its count of days and the lines between them, is one setting for
  both pages, so changing it on either changes the other.

:::

### Card Height

**Card Height**, first on every layout's Size & Spacing, sets how tall the whole card is: **Fit
content**, **Fixed height** with its **Height**, or **Maximum height** with its **Maximum Height**.
On a layout's page it writes `card_height` or `card_max_height` in that layout's block, and on
Layout Defaults at the top level, for every layout without a height of its own. Month's first
choice reads **Default height**, its own `632px`. A card of to-do lists alone, which shows no
layout, has it under **Card & Header**'s **General** instead, writing the top level.

Choosing **Fixed height** or **Maximum height** clears that layout's `height` and `max_height`,
which size the events area alone. The editor shows those two, as **Events Area Height** and
**Events Area Maximum Height**, only on a card that already holds one. See
[Card Dimensions & Scrolling](/features/layout-appearance#card-dimensions-scrolling).

On Agenda's page, **Columns Side by Side** below it lets a wide card run its days in
[columns](/features/list-view#list-in-columns), as cards you add now do. Once it does, **Height in One
Column** sets how tall the card is where it is too narrow for them.

On Agenda's page, **Compact Mode** below that holds **Compact Height** and **Compact Maximum Height**,
the card's height and its cap while a list is compact. Until set, the first follows the Height
and the second the Maximum Height that Card Height sets; see
[Compact & Expanded Heights](/features/list-view#compact-expanded-heights).

### Narrow Cards

**Narrow Cards**, on Size & Spacing, decides what the card draws where it is too narrow for its
days: **When Too Narrow** for Columns and Grid, with **Down To** where a choice needs it, and
each layout's **Minimum Day Width**, Month's included. On Month's page the heading
reads **Wide or Narrow Month**, since its Minimum Day Width chooses between Month's two forms. The
choices, and the YAML each writes, are under
[Setting It in the Visual Editor](/features/column-view#setting-it-in-the-visual-editor).

Under the headings, **At Common Card Widths** lists what each layout the card can show draws at
390 px, a phone; 480 px, a Sections column; 768 px and 1,280 px. That is the layout it opens in
and those the layout switcher offers, each drawing for example **3 days**, **List, 7 days**,
**7 days, scrolling sideways**, or for Month **Wide** or **Narrow**. It is left out where the card draws the
same at every width, as a List-only card does.

Under it, on Agenda's, Grid's and Month's own pages, **This card renders** gives that layout's
widths themselves: for Columns and Grid the width each
number of days needs and where the card turns into a list, and for Month the width it draws wide
from and the width a narrow month turns wide again from.

On a card with calendars and to-do lists, a line under them says that beside an open
[to-do sidebar](/features/todos#the-sidebar) these widths are the calendar's, not the card's.

**At Common Card Widths** shows the first draw, when a dashboard opens at that width. A card
already on screen keeps its layout a little past each width, as **This card renders** notes, so it
does not flicker on the line.

### State in Words

Under a setting's name, its facts say where its value lives, in words, so the state is never told
by color alone. Each kind of fact has a form of its own, and none of them can be pressed. A
setting at its default shows none, except where only some layouts use it; a screen reader still
reads **Default** with its name. The words are the same on every page; a layout's page title says
which layout they are about, and a calendar's page is about every layout the card shows.

| Fact                                                   | Form                    | Means                                                                                                                                                                  |
| ------------------------------------------------------ | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Set**                                                | a dot before the word   | Stored where you are editing: the layout, Layout Defaults, the whole card or a calendar                                                                                |
| **Whole Card**                                         | after a card icon       | On a layout's topic: one value for every layout. Whole Card's own pages leave it out                                                                                   |
| **Whole Card · Events, Weather & Language**            | after a card icon       | On a layout's topic: a whole-card setting at home on that page; its row opens it there                                                                                 |
| **Not in Grid**                                        | after a card icon       | A whole-card setting that layout draws nothing for, such as Open Links; under Layout Defaults, any setting a layout draws nothing for                                  |
| **Day List & Day Panel**                               | after Month's icon      | On Month's pages: a setting that acts on the narrow month's Day List and the Day Panel "+N more" opens in either form, never on the weeks, listed after the weeks' own |
| **Wide Month**                                         | after Month's icon      | On Month's pages: a setting only the wide month's days draw, such as the banners of long timed events                                                                  |
| **Only in List**                                       | after the layout's icon | On a calendar's page: a setting only some of the card's layouts use as they are set up, such as Compact Events to Show                                                 |
| **Also Applies to Entry 2**                            | after a calendars icon  | A calendar's name, shared by its entries under every profile                                                                                                           |
| **From Layout Defaults**, **From the Card**            | after ↳                 | Nothing is stored here; the value comes from Layout Defaults, or the card                                                                                              |
| **Grid Has Its Own: 12px**                             | after the layout's icon | Under Layout Defaults: Grid stores a value of its own, which applies there                                                                                             |
| **Grid Default: 12px**                                 | after the layout's icon | Under Layout Defaults: Grid stores nothing and uses its own default                                                                                                    |
| **Uses Grid's Default, Not 15px From Layout Defaults** | after the layout's icon | Under Grid: Layout Defaults stores a value Grid's own default takes over from                                                                                          |

Under a card-wide setting that some calendars set for themselves, such as Event Color, a
line reads **Set on Calendars:** with the name of each calendar entry that stores its own value,
as in **Set on Calendars: Ben, Bin Day**. Under the event parts, each entry is named with the
parts it sets, as in **Set on Calendars: Ben (Location, Countdown)**. Unlike the facts above,
those names can be pressed: each opens that entry's page.

A setting with a stored value is always open, with **Reset** in plain view right after **Set**,
on the side away from ⓘ. **Reset (In the Day Header)** keeps the setting open and names the value
it goes back to, or **Reset (Empty)** where nothing comes back; **Remove Setting** resets a
setting and folds it. A group of chips has one button for all of its chips stored here, **Reset
Parts** for an event's parts and **Reset Controls** for the toolbar's and the lines under them,
after a line saying where each chip's state comes from: **Chosen Here**, **From Layout Defaults** or a layout's **Default**, and on Full-Size Settings **Set for Full Size**, **Full-Size Default** or **From the Card**. A dropdown may also
show Home Assistant's own ✕, which empties it, the same as its Reset.

A folded setting shows the value that applies. Where nothing is stored, it names it: a setting
that follows another says so, as in **Same as Weekday Color**, and any other names what it does,
such as **No Limit**, **None** or **Theme Default**.

### Adopting the Layout Format

The editor opens a card from any earlier version as it is. It shows what the card shows, says
nothing about its format and sends nothing, so closing the editor without a change leaves your YAML
exactly as you wrote it.

Your first change writes the whole card in v8's format, that change included, and Home Assistant's
**Save** keeps it. The card looks the same but for what you changed. **Cancel**, or **Undo** back to
where you started, leaves the YAML as it was.

```yaml
# Written by the visual editor
config_version: 8
view: agenda
agenda:
  list:
    event_font_size: 18px
```

- **Each layout has a block:** `agenda` for List and Day Cards, `time_grid` for Grid and `month`.
  What you set for all of Agenda goes under `agenda` itself, what you set for one mode under it, as
  `agenda → list` does.
- **What an older card says alike for List and Day Cards** is written once, for all of Agenda, which
  Summary then takes too.
- **A value for the whole card reaches every layout** that has none of its own, Grid and Month
  included. Where an older card's Grid or Month drew its own default instead, the first save writes
  that default into the layout's block, so nothing moves.

A calendar with `show_location: false` or `show_description: false` on a card saved before v6 is
named in a line as the editor opens, since an event's details now show what those hide. **Make It
Private** sets `private: true` on that calendar as one undo step; see
[Hidden Fields Now Show in the Event Details](/guide/upgrading#hidden-fields-now-show-in-the-event-details).

::: details What the First Save Keeps & Leaves Out

- Every line you wrote stays as you wrote it, including one set to its default, such as
  `show_month: true`, one left empty, and one the card can't use, such as `axis_width: 4rem`. It
  keeps its place where that means the same in v8, and moves into its layout's block where it was
  written under `list:` or `column:`.
- Comments go, as with every card Home Assistant's visual editors save.
- A line `card_id` comes with it, such as `card_id: k3f9x2ab`. It tells a card from others much like
  it, so each device keeps [what it remembers](/features/header-toolbar#what-each-device-remembers)
  when you edit several at once. You never have to set it.
- What the card never drew goes too, without a notice:
  - [deprecated options](#deprecated-options)
  - an entry naming no calendar or to-do list
  - a `weather:` block with no entity to draw from
  - a line under `overlay:` that full size never reads, such as `todo_lists`
  - an older line that says something else than a v8 line on the same card, where the v8 line counts
- Later saves remove a line you wrote only when you change that option. Setting an option back to
  its default in the editor removes the line, except where the default a layout inherits is another
  one.

:::

::: details When the Editor Will Not Edit a Card

**This Card Uses a Newer Configuration** takes the editor's place where the card's `config_version`
is higher than 8, the version this editor writes, usually because a newer Calendar Card Pro saved it.
It changes nothing. Update Calendar Card Pro, or edit the card in Home Assistant's code editor.

:::

### Switching an Existing Card to Grid

Grid starts from some defaults of its own, such as a smaller event text. A value you set under Layout
Defaults replaces them in Grid as in every other layout, so choosing Grid as the Starting Layout
keeps what you chose, and copies nothing into Grid's block:

```yaml
view: time_grid
event_font_size: '18px'
event_background_opacity: 5
```

Options you did not set use Grid's defaults without writing them into YAML. To give Grid another
value, open Grid under **Layouts**; **Reset** there goes back to the card's.

### YAML & View Defaults

The editor does not change the renderer's precedence rules. With no per-view override,
these top-level values behave as follows:

| Top-Level YAML            | List              | Day Cards         | Grid              | Month             |
| ------------------------- | ----------------- | ----------------- | ----------------- | ----------------- |
| `show_empty_days: false`  | Hides empty days  | Keeps empty days  | Keeps empty days  | Draws every day   |
| `show_past_events: false` | Hides past events | Hides past events | Keeps past events | Keeps past events |
| `show_location: true`     | Shows locations   | Shows locations   | Hides locations   | Shows locations   |

Set the corresponding value under `agenda:`, `time_grid:` or `month:` to change that layout, or open
that layout under **Layouts**; Month always draws every day of its weeks. Grid also substitutes its own styling defaults, even when you
set a different top-level value. All fourteen are listed in
[Grid Options That Start From a Different Default](/features/grid-view#options-that-start-from-a-different-default).
Column's two substitutions are listed in
[Column Options That Start From a Different Default](/features/column-view#options-that-start-from-a-different-default),
and Month's three in
[Month Options That Start From a Different Default](/features/month-view#options-that-start-from-a-different-default).

## 👥 Profiles

The overview's **Profiles** block holds everything the card shows, as
[profiles](/features/people): a person, a place or anything else that holds calendars and to-do
lists, with one color, avatar, chip, lane and Who Sees It for all of them. Each profile is a row, in
the card's order, which is also the order of its chips, its lanes and Assigned To.

A row shows the profile's drag handle, its avatar ringed in the profile's color, and its name in
bold, and on a second line each calendar and list it holds, after the icon of its kind, with a lock
after a private calendar, or **No calendars or lists**. An icon or an emoji avatar already sits on
a disc of that color, so it takes a thin edge instead of the ring. Pressing the row opens [the profile's page](#a-profiles-page). **Add**
sits at the end of the block's header, and **All Calendars & Lists** follows the rows, where
[Move & Copy](#move-copy) is. On a card with nothing yet, the block says **Nothing on This Card
Yet** and **Add a calendar or to-do list to start.**

A row's ⋮ opens its actions:

| Action                     | What it does                                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Move Up**, **Move Down** | Moves the profile with its calendars and lists, so its chip, its lane and its place in Assigned To move too                           |
| **Duplicate**              | Adds a copy after it under the next free name, such as **Anna 2**, with a copy of each of its calendars, and opens it; lists stay put |
| **Remove**                 | Removes the profile with every calendar and list under it                                                                             |

- **Reorder without dragging, too.** **Alt+↑** and **Alt+↓** move a focused row; Space on the
  handle grabs the profile, the arrow keys move it, Space drops it and Escape puts it back. Every
  move announces the new position, such as **Ben, position 2 of 4.**
- **Remove asks nothing.** A line takes the row's place, such as **Removed Ben, with 1 calendar
  and 1 list, from this card.**, and focus moves to the profile drawn in its place. **Undo** puts
  Ben back and focuses his row. Nothing is deleted in Home Assistant.
- **Duplicate leaves the lists alone**, since a list is on a card once; the copy's calendars are
  second entries of the same calendars.

On a card with to-do lists, the block also holds what the lists need saying, such as **Add To-dos to
Switcher** where the layout switcher leaves the To-dos view out; see
[The To-dos Page](#the-to-dos-page).

### Adding a Profile

**Add** opens the editor's own dialog for a new profile, with focus in **Name**. Nothing is
written until its **Add** button, which puts the profile on the card with what it holds, as one
undo step, and opens its page.

| In the Dialog             | What it holds                                                                                                                    |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Name**                  | What the card calls it. As you type, **Found in Home Assistant** offers matching people, calendars and lists, one press each     |
| **Home Assistant Person** | Gives it their name and picture; it doesn't change who can see the card                                                          |
| **Avatar**                | **Automatic**, **A Person’s Picture**, **Picture**, **Icon**, **Emoji**, **Letters** or **None**, and the value the choice needs |
| **Color**                 | **Automatic**, a swatch, or **Custom…** for a CSS color, theme variable, template or `home-assistant`                            |
| **Calendars & Lists**     | What it holds, chosen under **Add a calendar or list**, each with ✕ to take it out again: any number, or none                    |

- **An offer is one press.** **Link Anna** links a person, **Add calendar: Anna** picks a calendar,
  and **Add to-do list: Anna** picks a list. When matching sources of the same kind share a name,
  each suggestion also shows its entity ID, such as `calendar.anna_home`, even if only one of
  them appears in the suggestions. **Use All 3** takes every suggestion at once. Typing never
  replaces the name.
- **A blank name is filled from a pick**, the person's name first, else the first calendar's or
  list's, as **From Anna, picked below.** says. So one plain calendar is pick and **Add**.
- **A name already on the card** says **Anna is already on this card.** with **Open Anna**, which
  opens her page, and **Add** stays off.
- **A calendar already on the card can be added again**, under this profile as a second entry with
  settings of its own; see [One Calendar in Two Profiles](/features/people#one-calendar-in-two-profiles).
- **A list already on the card moves.** A list is on a card once, so one another profile holds says
  **Under Family now. It moves here.**, and **Add** moves it.
- **Cancel**, the ✕ in the dialog's header, or Escape closes the dialog and writes nothing. Escape
  closes this dialog alone, never Home Assistant's around it.

Under the picker, **Create a New To-do List in Home Assistant…** and **Create a New Calendar in
Home Assistant…** make a Local To-do list or an empty Local Calendar in Home Assistant, with a name
and an **Icon**, and a line such as **Becomes todo.groceries** naming the entity it becomes.
**Create** runs Home Assistant's own setup and adds the new list or calendar to the dialog's picks,
leaving **Add** open. Only a Home Assistant administrator can create lists and calendars: for
anyone else both offers are off, with that reason under them.

::: details When Creating Takes a Different Turn

- Home Assistant already holding a list or calendar of that name says so, as in **Home Assistant
  already has a list named Groceries.**, with **Use Groceries** to pick that one instead.
- A new list Home Assistant has not listed yet reads **Created, but Home Assistant hasn’t listed it
  yet. It will appear in the picker shortly.**
- A list created without its icon says **Created Groceries, but its icon wasn’t set.**, with **Use
  Groceries**.
- Where Home Assistant refuses, its own message follows **Home Assistant couldn’t create the
  list.**
- The two offers are in **Add** only. To put a new list under a profile that already exists, create
  it in Add, or in Home Assistant, then add it on the profile's page.

:::

### A Profile's Page

A profile's row opens its page, with the profile's name as its title and **Profile** under it. Its
settings apply to every calendar and list under it; see [Profiles](/features/people) for what each
does on the card.

| Heading                    | What it holds                                                                                                                                            |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Profile**                | Its avatar and name, then **Name**, **Home Assistant Person**, **Avatar** with the value its choice needs, **Picture Size** for a picture, and **Color** |
| **Calendar Filter & Lane** | **Show in Calendar Filter** and **Hidden by Default**, then **Lane**                                                                                     |
| **Who Sees It**            | Its [conditions](/features/people#who-sees-a-profile), in Home Assistant's own Visibility editor, for its calendars, its lists, its chip and its lane    |
| **Calendars & Lists**      | Its calendars, then its lists, a row each with a drag handle and a ⋮, opening that one's page, then **Add a calendar or list**                           |

At its foot, **Remove Anna** removes the profile and what it holds, as a line above it says, such as
**Removes Anna and 2 calendars from this card. Nothing is deleted in Home Assistant.** **Move Them
First** beside it opens [Move & Copy](#move-copy) with her calendars and lists chosen.

- **Name** left empty takes its Home Assistant person's name, else its first calendar's or list's. A name another profile goes by is kept, with
  **Ben already goes by this name on the card.** under it.
- **Avatar** and **Color** are explained under [Name, Color & Avatar](/features/people#name-color-avatar).
  **Picture Size** appears for **Picture** and **A Person’s Picture**.
  The profile page, **Add**, and **Move & Copy** when making a new profile all use the same
  **Custom…** choice below the color swatches.
- **A calendar's row** names its entity id and what it shows, a lock for a private one, **New** for
  an entry a split wrote, and **Same events as entry 1** for a copy that shows the same events. A
  calendar listed twice under the profile draws its entries together.
- **A handle** moves its calendar, with every entry of it under this profile, among the profile's
  calendars, or its list among the profile's lists. Space on the handle grabs it, the arrow keys
  move it, Space drops it and Escape puts it back; **Alt+↑** and **Alt+↓** move a focused row at
  once. Another profile's order stays as it is, the same calendar's included.
- **A row's ⋮** holds what acts on that one, as the table below says. A calendar's or a list's own
  page has no ⋮: its actions are here, one level up, and **Remove** is at its page's foot.

| Row          | Its ⋮                                                                                                                                           |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Calendar** | **Split This Calendar**, **Show Twice Here**, **Move To…**, **Copy Settings** and **Paste Settings**; see [Calendar Actions](#calendar-actions) |
| **List**     | **Move To…** and **Copy Settings To…**, each opening [Move & Copy](#move-copy) with the list chosen                                             |

- **Add a calendar or list** puts a calendar under the profile as an entry of its own, one already
  on the card included, and a list not on the card yet. Where more viewers would see the calendar than
  now, it asks first, and writes nothing until you check that. A list already under another profile says
  **Chores is under Ben. A list can be on the card once.**, with **Move Here**, which opens Move &
  Copy at its review; where more viewers would see the list there, the review opens at once.
- **Show in Calendar Filter** appears while the toolbar shows a
  [calendar filter](/features/header-toolbar#leaving-a-calendar-out-of-the-filter), and **Hidden by
  Default** while that filter lists the profile.
- **Lane** is **Its Own Lane**, **Share a Lane** with **Share With** naming another profile, or **No
  Lane**; a lane name written by hand reads **Named in YAML**. See
  [One Lane per Profile](/features/people#one-lane-per-profile).
- **Who Sees It** shows a YAML box where Home Assistant's Visibility editor is missing, or where the
  conditions hold something it cannot show.

### Move & Copy

**Move & Copy** moves calendars and lists to another profile, shows a calendar a second time, or
copies one calendar's or list's settings onto others. Open it from
[All Calendars & Lists](#all-calendars-lists), with a row chosen or with the search shown there;
from a row's **Move To…** or **Copy Settings To…** on a profile's page, with that row chosen; or from
a profile's **Move Them First**, with its calendars and lists chosen. Nothing is written until its last step, and that step is one undo step.

| Step       | What it asks                                                                                                                                                                                                                  |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Action** | **What do you want to do?**: **Move calendars or lists to another profile**, **Show a calendar twice** or **Copy settings between calendars or lists**                                                                        |
| **Choose** | What it acts on, from every calendar entry and list under its profile, with a search and the **Show** chips **All**, **Calendars** and **Lists**; to copy settings, the one to copy from                                      |
| **Where**  | To move, a profile under **Move them to**, or **New Profile** with a name and a color, **Automatic** as in Add; to show twice, a profile under **Show it again under**, the same one included; to copy, the ones to copy onto |
| **Review** | What changes, then **Move**, **Show Twice** or **Copy Settings**                                                                                                                                                              |

A move's review starts with **Who Sees It**. Where a calendar or list leaves a profile with
conditions for one whose conditions differ, the box turns to a warning, and **Move** waits for
**I understand other people may see these events.** to be checked. For a list, it then says which
of its to-dos count as the new profile's under **Only**.

Below that, each calendar and list moved is drawn beside its new profile: **From** and **To**, each
with the profile's avatar and name, and a row each for **Who Sees It**, **Color**, **Before
Titles** (the avatar and label drawn before its titles), **Calendar Filter** and **Lane**, today's
on the left and the new on the right. A calendar or list with a color of its own keeps it. Showing a
calendar twice compares it the same way, under **Now** and **Also Under**. The review ends with what
stays, which profile's color an event shared by a calendar under several profiles now takes, and a
profile the move leaves empty.

- **A move changes which profile holds a calendar or list, and nothing else.** Each keeps its own
  settings, its label included, and no to-do changes.
- **A row that cannot be chosen says why**, such as **A list can be on the card once.** for showing a
  list twice, **Already under Ben.**, or **Settings copy between calendars, or between lists.**
- **Show a calendar twice** starts the new entry with the first one's settings; both show the same
  events until you change one.
- **Copy settings** carries no calendar or list itself, no name and no profile, and lists each setting
  it changes, as **Event Type: All events → Only all-day events**. A calendar copied onto keeps its
  own **Private**, so a copy never makes a private calendar public.
- **A line on the overview names what was done**, such as **Moved Chores to Ben**, with **Undo**. A
  profile the move left empty stays, with **Anna holds no calendars or lists now.**, **Remove Anna**
  and **Keep**.

### All Calendars & Lists

**All Calendars & Lists**, under the profiles' rows, lists every calendar and list on the card under
the profile it is in, each profile's head with its ringed avatar and the rows indented under it, and
moves them: drag a row by its ≡ handle to another place in its profile or
into another profile. A search and the **Show** chips narrow the list, a row opens its page, a
profile's head opens the profile's page, and Back returns here.

- **A drag writes once, as one undo step**, and the line it leaves says where the row went, with
  **Undo** and what it took from a new profile. Calendars stay among calendars and lists among
  lists. In its own profile a calendar
  shown twice moves with both its entries; into another profile one entry moves, and where that
  profile shows the same calendar already, it goes after that calendar's entries.
- **From the keyboard**, Space on a handle picks the row up, ↑ and ↓ walk every place it can go,
  across profiles, and Space drops it; Escape puts it back. The line under it says where it would
  land and what it takes from the new profile, such as its color and lane.
- **A move that lets more people see a calendar or list asks first**, where its new profile has
  other conditions in **Who Sees It**, or none: **Cancel** (or Escape) puts it back, writing
  nothing, and **Move** moves it. Changing the search or a chip while it asks puts it back too.
- **A row's ⋮** offers **Move Up** and **Move Down** within its profile, and **Move To…**, **Show
  Twice** and **Copy Settings To…**, each opening [Move & Copy](#move-copy) with that row chosen.
  **Move & Copy** beside the chips opens it with the search and chip shown here, to move several
  at once.
- **While a search or a chip narrows the list, the handles hide**, since a place among hidden
  rows can't be shown; show all, with no search, to drag.

### Upgrading to Profiles

A card written before profiles, with its calendars under `entities:` and its lists under
`todo_lists:`, opens read as profiles, and the card looks the same but for what
[Older Configurations](/features/people#older-configurations) lists. Your first change writes every
calendar and list under `profiles:`, together with the
[layout format](#adopting-the-layout-format).

## 📅 Calendars

Each calendar under a profile has a page of its own, opened from its row on the profile's page,
from All Calendars & Lists, or by search. A calendar can sit under several profiles, or twice under
one, each time as an **entry** with settings of its own. Entries that keep the same events say so,
as in **Same events as entry 1**: each of those events then shows twice. That is how one calendar
can show its all-day events in one color and its timed events in another;
[Split This Calendar](#split-this-calendar) builds it in one step.

### Entry Pages

A calendar's page is titled with its name; where it has several entries, the line under it says
which entry it is, as in **Entry 2 of 3 · calendar.anna**. **Previous Calendar** and **Next
Calendar** step through every entry on the card without going Back, and **Calendar** points the
entry at another calendar, keeping its settings. Then **From Anna** names the profile it is under,
**Takes Anna’s avatar, color, chip, lane and who sees it.**, with **Edit Anna**, which opens her
page. **Back** goes to her page, on the row that opened this one.

| Heading                    | What it holds                                                                                                                                                                                                                                                   |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Name & Look**            | The calendar's **Name** on the card first, then **Own Color**, **Show Avatar**, [its label](#per-calendar-labels) with Label Icon Color and Image Size, **Event Title Color**, **Text Scale** and [Private](/features/core-settings#keeping-a-calendar-private) |
| **Label & Color by Words** | [Rules](#label-color-by-words) that give events a label and a color by the words in their titles                                                                                                                                                                |
| **Which Events**           | [Split This Calendar](#split-this-calendar), Days of the Week, Event Type, Starts At or After, Starts Before, All-Day Events Expire At, Hide Events Containing, Only Show Events Containing and Compact Events to Show                                          |
| **Text Replacement**       | Find and Replace With, rewriting the event's title, location or description                                                                                                                                                                                     |
| **Ages & Anniversaries**   | Year Pattern and Read Year From, where an event's year is read for [ages and anniversary counts](/features/event-content#birthday-ages-anniversary-counts)                                                                                                      |
| **Multi-Day Events**       | Whether this calendar's long events split across days, and how Grid draws them                                                                                                                                                                                  |
| **Visible Event Parts**    | Whether this calendar's events show their time, location, description, countdowns, time left and weather on the card, its Location Icon, and what its countdowns do                                                                                             |

Who sees the calendar at all, its chip in the calendar filter and its lane are its profile's, on
[the profile's page](#a-profiles-page), so its own page offers none of them. To show a calendar only
on some days of the week, use **Days of the Week** under **Which Events**.

::: warning Changed in v6: Never Show Is Not Private
**Never Show** under **Visible Event Parts** leaves a calendar's locations or descriptions out of its
event rows only. The [event details](/features/actions#event-details) a tap opens still show them.
To keep what a calendar's events say off the card, popover included, switch on **Private** under
**Name & Look**. It hides them from everyone, you too; to see your own titles, put the calendar in two
profiles and set **Who Sees It** on each, one for you without **Private** and one for the others with it. See [Keeping a Calendar Private](/features/core-settings#keeping-a-calendar-private)
and [Hidden Fields Now Show in the Event Details](/guide/upgrading#hidden-fields-now-show-in-the-event-details).
:::

**Hide Events Containing** and **Only Show Events Containing** write `blocklist` and `allowlist`.
Each takes one word or phrase at a time, matched as written, so punctuation needs no escaping, and
each is ready to type in the moment it is added. They check the event title unless **Match
Against** names another field.

The calendar's name belongs to the calendar, not to one entry: changing it on one entry changes
every entry, under any profile, and the page says so.

A calendar's settings are stored once and apply wherever a layout uses them, so its page shows
those any of the card's layouts use, and a setting only some of them use says which, as in
**Only in List**.

::: details Which Layouts an Entry Page Covers
The page covers the layout the card opens in, the layouts the layout switcher offers while it is
shown, and List where Columns or Grid fall back to it on a narrow screen. Event Weather, for
example, says **Only in List** where only List shows the forecast beside events. A search result
for a setting none of them uses opens the page with that setting's layout added, until you leave
it. A setting left on **Follow the card** takes the card's value in each layout, so where those
values differ, **Reset** reads **Reset (Follow the card)** rather than naming one of them.
:::

::: details Using a Pattern Instead of Words
The **Use a Pattern** link under a list switches it to the regular expression the card stores. A
pattern the card cannot read is flagged at the field: the card ignores that pattern, so it stops
filtering events.
:::

**→ [Entity configuration options](/features/core-settings#available-options-for-entity-configuration-objects)** — everything an entry page can set.

### Label & Color by Words

A calendar's [rules](/features/filtering#labels-colors-by-words) give the events whose titles hold
certain words a label or a color of their own.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_editor_rule.png" alt="One rule open in the visual editor: birthday and party on a line each with Add Words and Use a Pattern below, Match Words set to Anywhere, Label Type to Text or Emoji with a birthday cake as the label, and Color open on Pink, with Calendar Color and Follow Home Assistant above the color swatches and Custom below them" width="400"><br>

Under **Name & Look**, a calendar's page lists its rules: each row shows the rule's label as the card draws it, its words, and how they match and its color
where it sets them. A row opens in place to **Move Up**, **Move Down** and **Remove**, then
**Words**, **Match Words**, **Label Type**, **Label** and **Color**; **Add Rule** after the last adds
one, open and ready for its words. The first rule whose words an event's title holds gives the event
its look, so the order of the rows is the order the rules are tried in. Each change is one step
**Undo** takes back, and searching for words such as _keyword_ or _label by word_ finds the section.

Add one word or phrase per line. Punctuation matches literally, and letter case doesn't matter.
Choose **Use a Pattern** to edit the regular expression directly, or **Use Words** to go back if the
pattern can be represented as literal words. Paste one alternative per line into a single-line
pattern to join them with `|`. A pattern already stored with line breaks opens as written, and an
invalid pattern is flagged at **Words** without being removed.

For the label, type text or an emoji, pick an icon or have it follow Home Assistant, or choose an
image by entering a picture path or picking a person. A label with several parts stays as written
in YAML. Choosing a label type or source saves the value the new control starts with. If it
starts empty, the rule uses the calendar's label until you enter a value or pick a person.
**Undo** restores both the previous label and its control.

Open **Color** to choose a swatch, follow **Home Assistant**, or enter a
CSS color, theme variable or template under **Custom…**. **Calendar Color** clears the override.
A rule whose words the card cannot read says so on its row. On a private calendar the list says
its rules do nothing, since a private event keeps the calendar's look.

**Fold Into Rules.** A calendar listed once per keyword, each entry with **Only Show Events
Containing** and its own label or color, and a last entry for everything else, is the way cards
gave events a look by their words before rules existed. Where such a calendar's events would draw
exactly the same as rules, its group on the profile's page offers **Fold Into Rules**, which turns
the entries into one entry with a rule each, in their order, as one step **Undo** takes back. The
heading of its lane and its dot in the calendar filter then show the calendar's own label and
color, rather than the first keyword's. Nothing is folded until you press it.

### Calendar Actions

A calendar entry's row on [its profile's page](#a-profiles-page) has a ⋮, which acts on that
entry, within the profile it is under. Its own page has none.

| Action                  | What it does                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------ |
| **Split This Calendar** | Opens the entry's page at [Split This Calendar](#split-this-calendar)                            |
| **Show Twice Here**     | Adds a second entry for the calendar right after it, under the same profile, and opens the copy  |
| **Move To…**            | Opens [Move & Copy](#move-copy) at its Where step, with this entry chosen                        |
| **Copy Settings**       | Takes this entry's settings, without the calendar itself, its name, its profile or **Private**   |
| **Paste Settings**      | Applies them to this entry, keeping the calendar it reads, its name, its profile and **Private** |

- **Remove** is at the foot of the entry's page: **Remove Ben**, or **Remove This Entry** where the
  profile holds the calendar more than once, which leaves the profile and the rest. It asks
  nothing: a line on the overview names what went, such as **Removed Ben**, and **Undo** puts it
  back exactly.
- **The copied settings outlive the dialog**, so settings copied while editing one card can be
  pasted into another; **Paste Settings** names where they came from.
- **A second entry shows the same events as the first** until one of the two sets Event Type
  or a word list, so until then every event shows twice, unless Filter Duplicates is on; the page
  says so.
- **The calendar an entry reads can change**: its page's **Calendar** field points it at another
  calendar and keeps its settings, except its Name, which belongs to the calendar, so an entry
  pointed at a calendar already on the card takes that calendar's, and its page says so. A calendar
  already private or filtered on the card stays so: any filters it has replace the entry's.
- **To show it under a second profile**, use **Show Twice** on
  [All Calendars & Lists](#all-calendars-lists), or [Move & Copy](#move-copy).

### Reordering

A profile's calendars keep the order they are written in, which decides which of them keeps an
event several of them hold, under [Filter Duplicates](/features/filtering#filtering-duplicate-events),
together with the order of the profiles themselves. Move a calendar among its profile's calendars,
or a list among its lists, by its handle on [the profile's page](#a-profiles-page): drag it, or
grab it with Space and move it with the arrow keys, or press **Alt+↑** or **Alt+↓** on its row.
[All Calendars & Lists](#all-calendars-lists) moves them too, there with **Move Up** and **Move
Down** in a row's ⋮ as well, and into another profile.

To reorder the profiles, see [Profiles](#profiles). An entry keeps its place among its calendar's
other entries, because the first entry decides how a duplicated event looks.

### Split This Calendar

**Split This Calendar** turns one entry into two, each with its own color and label, and writes
both in one step that **Undo** takes back. From its Colors step on, the preview draws the two
parts, which reach the YAML only once you split, as with
[Quick Setup](#quick-setup); **Cancel** or Escape puts the entry back as it was. Use it to show a calendar's all-day events apart from
its timed ones, or the events mentioning certain words apart from the rest. It is the first
row under an entry page's **Which Events**, and the first action in its row's ⋮ on its profile's
page. Both parts stay under
the entry's profile, and its page lists them with **New**.

It takes three steps:

| Step       | What it asks                                                                                                                                                                                                                        |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **How**    | **All-Day vs. With a Time**, or **By Words**: the words, whether to look for them in the event's title, location or description, and whether they match anywhere or only as [whole words](/features/filtering#matching-whole-words) |
| **Colors** | A color and a label for each part; the first keeps the entry's color. If the entry follows its profile's color, the first part previews that color and keeps following the profile unless you pick another source.                  |
| **Review** | Where the entry's events land, part by part, on the days the card shows: Month's weeks and Year's twelve months too                                                                                                                 |

Splitting all-day from timed events writes `event_type` on each part. Splitting by words writes
the words as `allowlist` on the first part and adds them to the second part's `blocklist`, with
`filter_match` on both where they match as whole words. Both
parts keep every other setting the entry had.

Each part uses the [same label choices as its calendar](#per-calendar-labels): **Text or Emoji**,
**A Tag**, **An Icon**, **An Image**, or **Several Parts** in order. For example, enter `[Home]`
on its own line under **Several Parts** to add a tag. Choose **None** to remove a part's label.

Every event the entry shows lands in exactly one part, so nothing shows twice and nothing goes
missing. Where two entries could not promise that, Split refuses and says why, with a way
forward:

- an entry that already shows only all-day events, or only timed ones, cannot split on that;
  use **Show Twice Here** on it and change the copy's Event Type instead;
- an entry with its own Only Show Events Containing cannot split by words, since one entry holds
  one list;
- an entry with its own Hide Events Containing can split by words, but **Match Against** and
  **Match Words** are locked to what that list already uses, since one entry holds one of each;
- an entry whose word list the card cannot read cannot split by words until it is fixed;
- an entry with its own **Compact Events to Show** clears it first, since two entries would
  double it.

## ☑️ To-do Lists

A to-do list sits under one profile, as a calendar does, and is added the same way: in
[Add](#adding-a-profile), or with **Add a calendar or list** on a profile's page, which writes it
under that profile's `todo_lists:`. [To-dos](/features/todos) says what the lists then do on the
card. On a card of lists alone, the Layouts block waits for a calendar; **Card Height** is then
under **Card & Header**'s **General**, where search finds it too, since such a card keeps its size
without a layout.

A list's row on its profile's page opens the list's page, titled with its name and its entity id.
It opens with **From Anna**, as a calendar's page does, and **Back** goes to her page.

| Heading                   | What it holds                                                                                                                                                               |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Name & Look**           | **Name**, **Own Color**, **Show Avatar**, its [label](/features/todos#showing-whose-list-it-is) as a calendar's page offers one, with Label Icon Color, then **Text Scale** |
| **Where It Appears**      | **Hide When Empty**, which [takes the list off](/features/todos#hiding-an-empty-list) while it has no open to-dos, and **Show on Calendar Days**                            |
| **What This List Can Do** | What its integration lets the card do with it, such as **Add · Check off · Rename · Delete · Due dates**                                                                    |

- **Own Color** reads **Same as Anna**, with its profile's name, until you choose one.
- **Show Avatar** puts the profile's avatar before its to-dos' titles, ahead of the list's own
  label.
- **Text Scale** sizes its to-dos on calendar days; 1 is the day's own size.
- **Label Type** picks the label's shape, and the fields after it follow it, as on a calendar's
  page: **Icon Source** with **Follow Home Assistant** takes the icon of the profile's first
  calendar, else its first list.
- **Show on Calendar Days** on a layout that draws lanes needs a lane, which is the profile's
  **Lane**; where the profile has none, the line under it says so.
- **Remove**, at the page's foot, asks nothing; **Undo** on the line it leaves puts the
  list back.
- **A list missing from Home Assistant** reads **Not found in Home Assistant** on its page.

Who sees a list, its chip and its lane are its profile's. To put a list under another profile, use
[Move & Copy](#move-copy).

**→ [To-do list options](/features/todos#adding-to-do-lists)** — what each list can set.

### The To-dos Page

The **To-dos** page holds what applies to every list: how the sidebar starts (**Sidebar**,
**Show** and **Minimum Rows**), where the To-dos view is offered (**Offered On**), how the sidebar
and the list rail look (**Density** and its text, under **Text & Spacing**), **Show Completed
To-dos** on calendar days, and the lock, **Allow Editing To-dos** and **Allow Deleting To-dos**. It
is under **Layouts** on every card with [to-do lists](/features/todos). On a card with a calendar, To-do
is also a choice of [Starting Layout](#where-the-card-opens).
The settings apply to the whole card, including when it opens full size.
On a card of lists alone the settings that act on a calendar wait for one, and a line names the
headings they leave out.

Card & Header gains a **Sidebar Button** chip, first among the toolbar's controls, and Full-Size
Settings one for the card opened full size. Where a layout switcher written without To-dos leaves
the card no To-dos view, the To-dos page and Profiles say so and offer **Add To-dos to
Switcher**.

Under **Full Size Only** the card leaves the view out by choice, and To-do cannot be picked as Starting
Layout. Layouts in Switcher shows its To-do checkbox unchecked, and checking it offers the view on the card
again; unchecking it while full size offers the view reads as Full Size Only. Full-Size Settings
shows the setting as **To-dos View** beside its own switcher, and To-dos View leads to Full-Size
Settings. Where nothing opens the card full size, the To-dos page and Profiles say so, with **Card
Tap Action** and the **Open Full Size Button** to open it.

::: details What the Editor Points Out

- A `todo.*` list among the calendars, where the card cannot read it, with **Move to To-do
  Lists**, under Profiles.
- A `todo_lists` written as something other than a list, which the card reads as none.
- A list and a calendar from one integration that puts its tasks on calendars too, with **Hide
  From Calendar**; see [On Calendar Days](/features/todos#on-calendar-days).
- A list named twice, which the card reads from its first entry, and entries that name no to-do
  list, which it skips. Both are named under Profiles, once the card has a list.
- A lock written as something other than on or off, which reads as on.
- A Home Assistant too old to show to-do lists, before 2023.12, or to change them, before 2024.1.

:::

### The First List & the Last

Adding the card's first list also adds To-dos to a layout switcher written out under **Layouts in
Switcher**, in the same step, so **Undo** takes both back. Removing the last list, or the profile
that holds the card's last lists, takes the card back to how it was before: To-dos leaves the
switcher, a card that opened in To-dos opens in the layout it returned to, and the `todos:` block
and the Sidebar Button's line go.

::: details What Removing the Last List Does Not Restore

- A `todos:` block, a `toolbar.todos` line or a `todos` switcher entry written before the first
  list was added goes too: on a card without lists none of them does anything.
- A `view: todos` written before goes too, and the card opens in the first layout of its switcher.
- A switcher written out with every layout, by unchecking To-dos, stays as written; on a card
  without lists it draws what an unwritten one draws.
- A `todo_lists` that held no list, such as `[]`, comes back as it was only in the editing session
  that saw it; later, removing the last list leaves `todo_lists` out.
- Entries in `todo_lists` that name no to-do list stay, for you to correct or remove.
  :::

## 🏷️ Per-Calendar Labels

A calendar's page opens **Name & Look** with **Name**, the
calendar's [name on the card](/features/core-settings#naming-a-calendar-in-the-card), then **Own
Color**, then **Show Avatar**, which draws the profile's avatar before each event's title, ahead of
the calendar's own label. The control after it is **Label Type**. **Event Title Color**, **Text
Scale** and **Private** close the heading. A label is the mark shown before every event from that calendar, after the avatar, and it
can be five things — nothing, text or an emoji, a tag, an icon, or an image — or several of them
together.

The editor reads the type from the value: `mdi:home` is an icon, `/local/work.png` is an
image, and anything else is text. So a calendar configured in YAML opens with the right
control already selected, without a `label_type` option anywhere in it. Only when the
value alone would give the wrong answer — picking **Text or Emoji** and then typing `mdi:home`,
for example, picking **A Tag**, or picking **An Icon** before choosing one — does the editor store
`label_type` alongside `label`, and then it takes precedence over the value.

Choosing **An Icon** or **An Image** first shows an **Icon Source** or **Image Source**
dropdown, which says where the label comes from. With **Custom icon** as the source you get
Home Assistant's icon picker. **Label Icon Color** appears for **An Icon**, and **Image Size**
for **An Image**, the types they affect.

**Several Parts** takes a line per part, each read as a label of its own: text or an emoji, a tag
in square brackets such as `[Work]`, `mdi:` and an icon's name, an image path, `person.` and a
person's name, or `home-assistant`. A line typed as `[Work]` is written as the tag part
`{ tag: Work }`. Choosing Several Parts starts from the label the calendar has; leaving it keeps
the first part of the type you choose. **Label Icon Color** and **Image Size** both appear for it;
see [Combining a Picture, an Icon & Text](/features/core-settings#combining-a-picture-an-icon-text).

::: tip Your Choice Wins Over the Value
Type `mdi:calendar` into the text box and the card renders it as the literal text
`mdi:calendar`, not as an icon. The editor records that you asked for text, so the value
is left alone rather than being reinterpreted. Switch **Label Type** to **An Icon** to
get the icon picker.
:::

**→ [Entity configuration options](/features/core-settings#available-options-for-entity-configuration-objects)** — the `label` option itself, and the rest of the per-calendar table.

## 🎨 Colors

Every color setting is one control. Closed, it shows a swatch of the color in use, its name and
where it comes from. Open, it offers what that setting can follow, such as **Default**, **Follow
Home Assistant** or **Calendar Color**, then Home Assistant's named colors as swatches, then
**Custom…**.

- **Custom…** takes any color the card can draw: a hex value such as `#e91e63`, a CSS color name,
  or a theme variable such as `var(--primary-color)`. You can also enter a Home Assistant template
  or `home-assistant` where the color supports those values, such as a profile's or a rule's color.
  Text the card cannot draw is flagged and not written; the color in use stays until the text is
  a color. In **Add** and **Move & Copy**, correct the text or pick another color before continuing.
- **Own Color** on a calendar or a list reads **Same as Anna**, with its profile's name, until you
  choose one: it draws in its profile's color. **Follow Home Assistant** on a calendar uses the
  color Home Assistant holds for that calendar, under Settings › Devices & Services › Entities,
  and names it; a calendar Home Assistant holds no color for falls back to the card.
- **A named swatch** writes Home Assistant's theme variable for that color, such as
  `var(--pink-color)`, so the color follows the theme. A hex value equal to a swatch's color, such
  as `#e91e63`, is shown as that swatch.
- **The last swatch** is a color of your own: pressing it opens your browser's color picker, and
  pressing it again closes the picker. The color you pick is written as a hex value. A color
  written in YAML that no swatch is shows there, chosen.
- **A profile's Color** in Add offers **Automatic**, the swatches and **Custom…**. **Automatic** names
  the swatch it picks, such as **Automatic · Teal**: the one farthest from every color the card
  already draws, those it takes from Home Assistant included, leaving out the grays and the palest
  yellows. Add writes that color, and a calendar or list new to the card writes none, so it draws in
  it; a list Add moves here keeps a color of its own. On the profile's page, **Automatic** names
  the color a profile written without one draws, such as **Automatic · Teal**, and choosing it
  removes the profile's `color`. There is no choice without a color: every profile has one.

**→ [Using the Colors From Home Assistant](/features/core-settings#using-the-colors-from-home-assistant)**
— what Follow Home Assistant reads.

## 🗂️ Every Setting on Its Page

Every page shows every setting that applies here, each on a row of its own: its name with its
[state words](#state-in-words) under it where it has them, its value, a chevron and an **ⓘ**, as in **Week Number Color · Primary
Text**. A setting at its default is just that row. Each heading and its settings sit in a card
of their own. Press the row to open Home Assistant's control for it below the row; press the
same spot again to fold it. Nothing is written until you change a value.

- **The row never moves.** Opening a setting draws its control under the row, so the state words, the
  **ⓘ** and the chevron stay where they were, and a second press always lands on the same row.
- **Settings you set stay open.** So do the few every card needs, such as Time Format. Leaving a
  page folds again what you opened there without changing it.
- **ⓘ** shows the setting's help under it. To a screen reader, an open setting is named with the
  words under its name, such as **Event Font Size, From Layout Defaults**, and the help is its
  description, on its own.
- **A switch** is Home Assistant's own switch row. A switch never opens, so it sits where the
  chevron sits on other rows, at the end of the row before its **ⓘ**; its state words, where it has
  them, are under its name. A row grows with a name that wraps, and the **ⓘ** stays level with the
  switch.
- **On a phone** the name gets the row's width: the value shows once you open the setting, and the
  state words sit under the name. On a wider screen the values line up in a column down every
  page, and **ⓘ** is always the last column.
- **A setting that needs another one** stays in its place until it applies, with what it waits
  for under its name, as in **Indicator Size** over **Appears once the Style is a dot, an icon or
  an emoji**. Several in a row waiting on the same setting share one line. Turning the other
  setting on brings them in.
- **A heading with nothing to edit yet** says why beside its title. While a part of each event is
  off, such as Location, its heading says **Off** with **Turn On**, which does what pressing the
  part under Visible Event Parts does, for the layout shown. Before a weather entity is chosen, the
  weather headings say **No Entity** with **Choose Weather Entity**, which goes to the picker. One
  line under the title names the settings it holds.
- **A value stored but not in use**, such as a description size while descriptions are off, is
  listed under its heading, as in **Stored but not in use: Description Font Size (16px)**, with its
  **Reset**. The feature is never switched on to show it.

## 🔎 Search

The search field at the top of the overview reaches every setting, including the folded ones,
the ones waiting on another setting, the ones only another layout offers, and
values stored but not in use. Typing turns the overview into a list of results, each with its
name, the page and heading it lives under, its current value, and where the value comes from;
with Show YAML Option Names on, its YAML path too. A value is the one its page opens with, for the
layout the search began in: a layout's page, one of its topics or Layout Defaults searches that
layout or Layout Defaults, and opens its results there; anywhere else, it is the layout the card
opens in. Where layouts hold different values, a result names the layout, as in **Grid: 12px**. **Search Settings** at the top of every page takes you to the field, and
**Back**, or Escape in an empty field, returns to the page. The **✕** beside the field, or Escape
in it, clears the search. On a very narrow screen, Undo, Redo and the other buttons sit on a line
under the field, so the field keeps room to type in.

Profiles are found by name, and so is each of a profile's own settings, under the profile's name,
such as **Lane** under **Anna**. A calendar's or a to-do list's settings are found under its
profile and its own name, or under Profiles where the two names are the same. With Show
YAML Option Names on, each shows where it is written, as `profiles[0].calendars[1].label`. A list
setting that waits on a calendar, as Show on Calendar Days does on a card with lists alone, opens
Profiles, where **Add** is.

Results that match alike list a page's main settings first, so `past` leads with **Show Past
Events**. Choosing a result opens its page at the setting, under the layout it belongs to,
highlighted, with **Return to
Results** above it, which brings back the query and the list. A result that is not on its page
yet is added there as it opens; one waiting on another setting says what it needs, as in
**Needs Show Description**. A calendar setting found on several entries is one row saying how many of them set it, as in
**Set on Calendars: 2**; press it to list each entry. **Edit Here** turns the card settings the search found into their
live controls, on the results list itself, and **Show as a List** goes back; a setting that is
waiting on another one, not in use, or only another layout's stays a row that opens it.

Search matches what the editor shows: a setting's name, the sentence explaining it, the choices
a dropdown offers, its page's and heading's titles, and a calendar's names. Typing `opacity`
finds **Past Event Opacity** and **Event Background Opacity**. It also matches the YAML option
name, so a key copied out of the [Configuration Options reference](/reference/configuration)
leads straight to its control, including the controls the editor names differently from the
option they write: `time_24h` finds **Time Format**. A path that starts with a layout's block,
such as `time_grid.day_spacing`, searches that layout, and one that names a mode, such as
`agenda.day_cards.day_spacing`, that mode: its value is shown, and its result opens
under it.

It also knows a few words people use for a setting whose name says something else: `12h` or
`AM/PM` finds **Time Format**, `hide past` finds **Show Past Events**, `newest first` finds
**Event Order**, `tomorrow` finds **Start Date**, and `exclude` or `blocklist` finds a calendar's **Hide Events Containing**.
A translated editor searches by its own language's words for these, and by the English ones
where it has none. Earlier names still lead somewhere, such as `separators` to **Size & Spacing** and `card displays` to the layout the card opens in, and the British
spelling of color finds every color setting.

Small words don't count, and nor do numbers: _font size of the day_ finds what _font size day_ does, and
_after 5 minutes_ finds **Return After**. A stretch of the day, such as _8 to 18_ or _7 am – 9 pm_, finds
Grid's **First Hour** and **Last Hour**.

Two jobs belong to Home Assistant rather than to this card, and search names them where they
are: `full width` finds **Card Width**, in Home Assistant's **Layout** tab above the editor, and
`who sees` finds **Who Sees the Card**, in its **Visibility** tab.

::: details How Search Reads the Editor

- Words match in any order, whatever their case or accents, so `wochennummern` finds the week
  numbers in a German editor.
- A setting found only by the sentence explaining it comes last, with the phrase that matched.
- A calendar's name, or its entity id, finds every setting of that calendar's entries, and a
  profile's name finds its page and its settings.
- A translated editor also finds every setting by its English name, so a name read in these docs
  works in any language.
- Where nothing matches, three or more letters still find a setting whose name holds them in
  order, so `evntfontsz` finds **Event Font Size**, and a typo or two in a word is forgiven, so
  `fomt size` and `seperators` find their settings; a word under four letters has to be exact.
- A word that is one of a setting's other names ranks right after a name that matches exactly.
- With nothing found, the editor suggests fewer words, or an option name from YAML.

:::

## 👆 Pick From Preview

**Pick From Preview** opens a setting by pointing at the part of the card it changes. Turn it on
with its button, after **Undo** and **Redo** beside the search field and at the top of every
page, then click a part of the preview: a day header, an event's time, a separator, the Grid's
hour labels. Its page opens with that part's heading at the top and its first setting marked, as
a search result opens one.

- While it is on, a line above the editor says so, with **Cancel**, and away from a touch screen
  that search or the pages reach the same settings from the keyboard. The part under the
  pointer is outlined and named, as in **Event Appearance › Location · Click to Edit**.
- One pick turns it off again, and so do **Cancel**, Escape, the button itself, and moving
  anywhere else in the editor. Picked from another page, its page says **Back to** and that
  page's name under its header, which returns there.
- The preview's own taps, holds and Grid's drag do nothing while it is on.
- In a stack, grid or conditional card, only the card you are editing answers, and the others stay
  as they are. Where the preview sits beside the editor, turning the pick on brings a card further
  down the stack into view.
- A profile's chip, its row in the filter's menu, the row heading its split there, and the header
  of its lane open the profile's page; a list's row in that split opens the list's page. A lane
  several profiles share by name opens **Calendar Lanes** on Event Appearance. The filter's button or row of chips,
  and **Only** in its menu, open the **Calendar Filter** chip. The mode button and its menu open the **Mode Button** chip. The layout switcher opens **Layouts in Switcher**
  on Start & Layout Switcher. A part only one layout has, such as
  the Grid's hour labels, opens on that layout's page; any other opens under the layout the
  preview shows. On Full-Size Settings, where the preview shows the full-size card, a part of its
  toolbar opens that page's **Toolbar**, and a part whose setting full size has its own value for opens
  that value under **Also Set for Full Size**.
- A heading's first setting opens there, as a search result does, even where it was folded.
- On a phone the preview sits below the editor. Tap a part once to outline it, then tap it again
  to open it; the editor scrolls back up to the setting.

::: details When Pick From Preview Is Not Offered

The button appears only where the editor can find the card's preview beside it, which is Home
Assistant's card editor dialog, on a sections dashboard and a masonry one alike. Beside other cards
it has to tell for certain which one you are editing, which it can in Home Assistant's own stack,
grid and conditional cards, and may not be able to in custom container cards. Anywhere else the
editor opens, and where it cannot tell, it draws no button, and the section rows and **Search**
reach every setting there as before.
Keyboard and screen reader users keep those too: Pick From Preview adds no tab stops.

:::

## ↩️ Undo & Redo

**Undo** and **Redo** sit beside the search field and at the top of every page. They cover
every change the editor makes: a value typed or picked, a reset, a profile, calendar or list added,
moved or removed, Move & Copy's last step, a split, and Quick Setup's **Apply**. Each puts the card back exactly as it was before
that step, so an option written at its default or a line the editor would otherwise tidy away
comes back as it was.

Outside a text field, Ctrl+Z (⌘Z on a Mac) undoes, and Ctrl+Y or Ctrl+Shift+Z (⌘⇧Z) redoes.
Inside one, those keys stay the text field's own. Undo opens the page the change was made on,
and says so, as in **Undid: Change Description. Showing Event Appearance.**

The history lasts while the editor is open. A change made outside it, such as an edit in Home
Assistant's code editor, ends what Undo can reach.

## 📋 Stored Settings

**Stored Settings**, under **More** on the overview, lists every value this card stores, in
words, grouped by where it lives: **Whole Card** for settings with one value for every layout,
**Layout Defaults** for the values every layout uses unless it has its own, then each layout,
**Profiles**, and **Full Size** for what `overlay` holds. It lists a value written equal to its default, one stored but not in
use, and a line written as `null` or empty, too; an action written as `null` reads **Nothing**. Anything not listed uses its default; a card that stores nothing says **No Stored
Settings**.

Each line shows its setting and its value; with Show YAML Option Names on, its YAML path too.
Pressing a line opens its actions under it:

- **Change Here**, which opens the setting's control right there and writes where the line lives;
- **Open in** its page, as in **Open in Days**, which opens the page at the setting, under the
  line's layout, or a calendar's or a to-do list's own page for its lines; the layout the card
  opens in and your own toolbar buttons are changed there;
- **Reset**, or **Remove** where the setting leaves its page, which removes the line. The line
  left in its place says what was reset, with **Undo**.

A layout's group adds **Reset All in Grid**. A line written at its default says **Same as the
Default**, one stored but not in use says when it would apply, and a line under Layout Defaults
says, a line per layout, which layouts keep a value of their own (**Grid Has Its Own**) or a
default of their own (**Grid Default**). Under **Full Size**, Full-Size Settings' own settings
open their actions as any line does; the other lines are named and tagged as
[Also Set for Full Size](#full-size-settings) names and tags them, and **Go to Full-Size Settings**
removes them there.

**Profiles** holds each profile in card order: its own settings, such as its color and
lane, with **Its calendars and lists follow. Change these on its page.** and **Go to Anna**, then
each of its calendar entries and lists, with **Go to** and the name of each. A profile that stores
nothing of its own is named, with **Go to**, where it holds a calendar another profile holds too.

Lines the editor does not own, such as options it does not know or a to-do list named a second
time, are listed under **Kept as Written**, and the editor keeps them exactly
as written.

## ⚖️ View Exceptions

To give one layout its own value, open it under **Layouts**, then use the ordinary controls on
its topic pages. The words under each say whether the value comes from Layout Defaults, from
that layout's own default, or from a value set for the layout (see
[State in Words](#state-in-words)).

For example, editing Event Font Size in Grid writes the grid value while leaving Agenda's
value alone:

```yaml
event_font_size: '14px'
time_grid:
  event_font_size: '16px'
```

A value set for the layout carries a **Reset**, which removes it and restores what the layout
would use without it, as its words say beforehand. It does not clear other layouts. Where one
mode control governs several options, its reset clears those options together, and
[Stored Settings](#stored-settings) resets a whole layout at once.

::: details What Each Layout's Block Keeps

- A value you change to what the layout would use without it is left out of its block, and follows
  later changes to where it comes from at once.
- A value your YAML already holds stays, even when it equals what the view would inherit or
  default to; the view shows it as set for that layout and offers its Reset.

:::

**→ [Column View](/features/column-view)** — the `column:` block, and what may go in it.

## ⚠️ Options the Card Ignores

When your YAML puts an option where the card does not read it, the overview opens with a row
saying how many, **Options the Card Ignores: 1**, whose page lists each such option, says where
it works and offers to move it there. On your dashboard the card ignores such an
option without a word, and only a development build warns in the browser console, so this is
where you find out.

```yaml
time_grid:
  toolbar: # ignored here: the toolbar belongs to the whole card
    show: true
```

**Move to Top Level** turns that into:

```yaml
toolbar:
  show: true
```

The editor lists five kinds:

- **A whole-card option in a layout's block**, such as `toolbar` or `event_tap_action` under
  `time_grid:`. It works only at the top level; see
  [Options That Cannot Be Overridden](/features/column-view#options-that-cannot-be-overridden).
- **A layout's own option in another layout's block**, such as `start_time` under `column:`,
  which belongs in `time_grid:`, or `compact_events_to_show` under `time_grid:`, which belongs
  in `list:`.
- **A layout's own option at the top level**, such as `hour_height`, which works only inside
  `time_grid:`.
- **A profile's or a calendar's own option outside it**, such as `show_in_legend`, a
  profile's, at the top level, or `name` in a layout's block. It has no Move button; set it on
  the profile or the calendar it is for.
- **A name the card does not know inside a layout's block**, often a typo. It has no Move
  button; fix it in YAML.

Home Assistant's own options at the top level, such as `visibility`, `grid_options` and
`view_layout`, are never listed: Home Assistant applies them to the whole card.

**Move** appears only where the destination holds no value for the option yet. Where it does,
moving would replace something you wrote, so the editor names the conflict and leaves it to you.
An option that belongs to two layouts, such as `min_day_width` at the top level, gets a Move
button for each. Until you move or remove it, the editor keeps the line as you wrote it.

## 🔄 Deprecated Options

Five options were removed in v3.0.0. They are **inert**, so a configuration still carrying one is not doing what it says:

| Removed                 | Use instead              |
| ----------------------- | ------------------------ |
| `max_events_to_show`    | `compact_events_to_show` |
| `vertical_line_color`   | `accent_color`           |
| `horizontal_line_width` | `day_separator_width`    |
| `horizontal_line_color` | `day_separator_color`    |
| `row_spacing`           | `day_spacing`            |

`max_events_to_show` is also recognized on a calendar under `entities:` or `calendars:`.

**The editor's next change removes them.** The overview counts them on the same row as the
[options the card ignores](#options-the-card-ignores), as in **Old Options: 2**, and its page
lists each under **Old Options** with its replacement. **Move to** carries the value to
its replacement, where that holds no value yet; otherwise the option simply goes with the next
change, and since it does nothing, removing it changes no behavior. A replacement is never filled
in without that button: the card has been running on defaults for those settings, so setting
them now is a change to make deliberately.

::: warning YAML Is Not Migrated Automatically
There is no runtime migration, so a deprecated option written directly in YAML is ignored and the card falls back to the default — it does not keep working under the old name.

Each deprecated option found in your configuration is reported in the browser console, naming the current option to use in its place. Open your browser's developer tools and look for messages prefixed with `📅 Calendar Card Pro`. If you manage your card in YAML, use the current names from the [Configuration Options reference](/reference/configuration).
:::

## 🌐 Editor Languages

The editor follows Home Assistant's language, or the card's own **Language** on
[Events, Weather & Language](#events-weather-language), and keeps its layout when the words run long: labels wrap rather than being cut off.

::: info Editor Language Support
The editor is available in **15 languages**, and the calendar itself in **41**. Besides English, thirteen are translated in full (Basque, German, Estonian, Italian, Japanese, Korean, Latvian, Lithuanian, Norwegian Bokmål, Polish, Slovak, Spanish and Swedish), and British English carries only the strings where it differs from US English.

A string not yet translated appears in English, so a partial translation is useful from its first string. If your language is not among the 15 the editor is entirely in English. Either way, calendar settings applied through it still display correctly in all 41 supported languages, and contributions of further editor translations are very welcome; see [Translating the Editor](/contributing#translating-the-editor).
:::

## 🗃️ Where Earlier Controls Went

Before v6 the editor was nine collapsible panels, with switches that narrowed them. Each of
those controls has a new home. Searching for a panel's old name, such as `day header` or
`separators`, finds the page that took its place; **Editing Settings For** and the switches find
nothing, and are explained below. What moved when profiles arrived is under
[Calendars, To-do Lists & Belongs To](#calendars-to-do-lists-belongs-to).

| Before v6                | Now                                                                                                                   |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| **Calendars**            | The overview's Profiles, a page per profile, and a page per calendar entry                                            |
| **Layout**               | The layouts' rows under Layouts; Size & Spacing; Grid's settings on Grid's topic pages                                |
| **Time Range & Content** | How It Opens, with Days to Show, and Which Events; Start Date, Time Format and Language on Events, Weather & Language |
| **Card & Header**        | Card & Header                                                                                                         |
| **Day Header**           | Days; First Day of Week on Events, Weather & Language                                                                 |
| **Events**               | Event Appearance, with what each event shows as a row of parts to press                                               |
| **Separators**           | Size & Spacing                                                                                                        |
| **Weather**              | Weather; the Weather Entity on Events, Weather & Language too                                                         |
| **Actions & Refresh**    | Taps & Refresh                                                                                                        |
| **Editing Settings For** | A page per layout, opened from its row under Layouts, and Layout Defaults                                             |

### Editing Settings For

The **Editing Settings For** dropdown is gone. To edit one layout, open its row under **Layouts**
on the overview, then one of its topics; to edit the values every layout shares, open **Layout
Defaults** under the rows. Each page names the layout it edits under its title, and **Also for**
there opens the same topic in another layout; see
[Options for the Selected View](#options-for-the-selected-view).

### Essentials Only

The **Essentials Only** switch is gone, because every page now shows
[every setting on its page](#every-setting-on-its-page), each one at its default folded to a
single row.

### Search & Customized Only

[Search](#search) is still at the top of the overview, now as a list of results that open each
setting where it lives. The **Customized Only** switch is gone: pages show what the card sets
anyway, and [Stored Settings](#stored-settings) lists every stored value in one
place, each with Change Here and Reset.

### Per-Calendar Panels & Actions

The calendar picker and the panel per calendar under it became
[Profiles](#profiles), with a [page per entry](#entry-pages). Copy Settings, Paste Settings and
Show Twice Here (once Duplicate) are a calendar's [actions](#calendar-actions) on its profile's page,
and Remove is at the foot of its own page. Remove no longer needs care because Undo takes it back, and splitting a calendar by event type is one step:
[Split This Calendar](#split-this-calendar).

### Calendars, To-do Lists & Belongs To

Up to v7.1 the overview listed calendars and to-do lists in blocks of their own, and a list's
page chose what it **Belongs To**. With [profiles](/features/people), each of those controls has
another home:

| Up to v7.1                                                         | Now                                                                                                           |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| **+ Add Calendar** and **Add To-do List**                          | **Add**, which adds a profile with its calendars and lists; or **Add a calendar or list** on a profile's page |
| The **Calendars** block and **Filter Calendars**                   | [Profiles](#profiles), a row per profile, and [All Calendars & Lists](#all-calendars-lists) with its search   |
| The **To-do Lists** block                                          | Each list on its profile's page, under **Calendars & Lists**                                                  |
| A list's **Belongs To**: **A calendar** and its **Calendar**       | The profile the list is under, which gives it its avatar, color, chip and lane                                |
| A list's **Belongs To**: **A lane of its own** and **Lane Name**   | The profile's **Lane**; a list can share a lane through its profile's **Share a Lane**                        |
| A calendar's **Show in Calendar Filter** and **Hidden by Default** | **Calendar Filter & Lane** on the profile's page                                                              |
| A calendar's or a list's **Who Sees It** conditions                | **Who Sees It** on the profile's page; a calendar keeps **Private**                                           |
| A calendar's **Lane**                                              | The profile's **Lane**                                                                                        |
| A calendar's **Accent Color** and **Event Color**                  | **Own Color**, unset **Same as** its profile, and **Event Title Color**                                       |

To put a calendar or a list under another profile, use [Move & Copy](#move-copy). How the card
reads a configuration written for the old blocks is on
[Older Configurations](/features/people#older-configurations).

**→ [Configuration Options reference](/reference/configuration)** — every option the editor
writes, with its YAML name.
