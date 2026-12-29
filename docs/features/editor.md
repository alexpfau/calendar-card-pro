# Visual Configuration Editor

Everything on this site can be set in Home Assistant's visual editor, with a preview beside it that changes as you do. No
YAML needed.

It opens when you add the card, and again with **Edit** on the card while you edit the dashboard. When you are done, press
Home Assistant's **Save**, and then **Done** to leave the dashboard's edit mode.

## 🗺️ The Overview

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_editor_v6.1.png" alt="The visual editor in dark mode beside a live preview of a Family card: a search field with Undo, Redo and Pick From Preview, Profiles with Anna, Ben, Leo and Family, three with faces and Family with its initial, each naming its calendar, an Add button and All Calendars & Lists, Whole Card's three pages, Layouts with List selected over Columns, Grid and Month, then Layout Defaults, Full Size with its Full-Size Settings row, and More with Stored Settings and Start From an Example" width="600"><br>

| Part                    | What is there                                                                                                                           |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Profiles**            | [Whose calendars and lists](#profiles) the card shows                                                                                   |
| **Whole Card**          | **Card & Header**: title and toolbar. [**Events, Weather & Language**](#events-weather-language). **Taps & Refresh**: what a press does |
| **Opening & Switching** | [**Start & Layout Switcher**](#where-the-card-opens), and [**Full-Size Settings**](#full-size-settings)                                 |
| **Layouts**             | Agenda, Grid, Month and Year, [a page for each](#options-for-the-selected-view), and **Layout Defaults** for all of them                |
| **More**                | [**Stored Settings**](#stored-settings), and **Start From an Example**                                                                  |

Each row says what its page is for. What is set shows on the page itself.

**Three ways to find a setting:** [search](#search) for it, [point at it](#pick-from-preview) in the preview, or open its
page. **Undo** takes back anything.

### Pages & Back

**Back** goes up one page, and Escape does too. **Documentation**, at the foot of a page, opens the part of this site that
explains it.

**Reset This Page**, at the foot too once something is set there, takes back every setting of the page in one step and says how
many: "Reset This Page (3 Settings)". Where a layout has a [bar of modes](#one-mode-at-a-time), it takes those of the chosen one.
**Undo** brings them back.

### Events, Weather & Language

What has one value for the whole card: **Start Date**, **Event Type**, **Hide The Card When Empty**, **Weather Entity**,
**First Day of Week**, **Time Format** and **Language**.

### Full-Size Settings

What the card opens with [over the whole dashboard](/features/actions#opening-the-card-full-size): its layout and mode, its
days, what a tap on a day does, its size and its toolbar. The preview shows it while you are there. **Full-Size Default** and **From the Card** say
where a value comes from that you haven't set. **Days To Show** is for Agenda and Grid alone, from two days up, and says so
where full size opens in another layout. For one day, open Grid in **Day**. When the card shows To-do, full size opens
there too, if it offers To-do.

### Return to Start

For a shared screen, on **Taps & Refresh**: **Return After** is the minutes without a touch, and **On Which Devices** says
where. Nothing goes back until you have set both. See
[Returning to the Start by Itself](/features/header-toolbar#returning-to-the-start-by-itself).

## 🪄 Quick Setup

Start from an example and answer a few questions, and you have a finished card:

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_quick_setup_v6.png" alt="Home Assistant's card editor with Quick Setup open on Starting Point, Family Hub picked among a Simple Agenda and five Example Stories, and the preview already drawing the Family Hub's grid of three days with its toolbar and each person's initial on their events" width="600"><br>

A new card offers it at the top. On any other card it is **Start From an Example**, under **More**.

1. **Starting Point:** a [Simple Agenda](/guide/usage#your-first-card), or one of seven
   [Example Stories](/reference/examples): [Family Hub](/guide/family-calendar), [Team & To-dos](/guide/coffee-shop),
   [Year on the Wall](/guide/year-on-the-wall), [Small Card, Big Picture](/guide/small-card-big-picture),
   [Compact Phone Agenda](/guide/now-and-next), [Birthdays & Holidays](/guide/birthdays-and-holidays) or
   [House Log](/guide/house-log).
2. **Who uses this card,** or its title and calendars. People from Home Assistant take one press, and what belongs to nobody
   goes into a shared space such as **Household**.
3. **Layouts & Toolbar:** what the card opens in, on wide cards and on narrow ones such as a phone.
4. **Shared Screen,** for some: whether it goes back to the start by itself.
5. **Weather** and **Taps.**
6. **Review,** and **Apply.**

The preview follows every answer, and nothing changes until **Apply**. After it, one **Undo** takes it all back, and Home
Assistant's **Save** keeps it.

- **It replaces the card's look,** and the review lists what. Your calendars keep their settings.
- **One calendar for several people,** such as a shift schedule: **Each Shows Only What Names Them** gives everyone the events
  with their name in the title. One that names nobody is then not shown.
- **A private calendar** stays private wherever you put it.

::: details What It Writes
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
  mode: column_list
  list:
    month_separator_label: true
```

:::

## 🚪 Where the Card Opens

**Start & Layout Switcher** says what the card opens in and what people can change it to:

- **Wide Cards:** the **Starting Layout**.
- **Narrow Cards:** another one for a phone or a narrow column, and how narrow counts as narrow. See
  [Starting Another Way on a Narrow Card](/features/header-toolbar#starting-another-way-on-a-narrow-card).
- **Layouts in Switcher:** a box for each layout people may switch to.

Where the two differ, a switch at the top shows either in the preview.

A layout the switcher leaves out says so at the top of its page, with the way to **Layouts in Switcher**.

## 🧭 Options for the Selected View

Each layout has its settings on a few pages:

| Page                 | What is there                                                                         |
| -------------------- | ------------------------------------------------------------------------------------- |
| **How It Opens**     | [Its mode, its days and its lanes](#how-a-layout-opens)                               |
| **Which Events**     | Past, all-day and longer events, duplicates, empty days, and a List's compact mode    |
| **Days**             | Dates, week numbers, today and weekends                                               |
| **Event Appearance** | Which parts of an event show, and how each looks                                      |
| **Size & Spacing**   | [Height](#card-height), gaps and lines, and what a [narrow card](#narrow-cards) draws |
| **Weather**          | The forecast in this layout                                                           |

**Layout Defaults** holds the values of all layouts. A layout with a value of its own keeps it. Year has one page for
everything.

The preview shows the layout you are editing, even if the card opens in another; a line says so. Under the pages stands
what pressing a day does, with a link to where the whole card sets it: "Pressing a day: Open Day".
A Grid that opens in **Day** has no such line, since its day is open already.

### How a Layout Opens

**How It Opens** is the first page of Agenda, Grid, Month and Layout Defaults:

- **Modes:** **Opens In** is the mode it starts in, and **Viewers Can Pick** the ones the
  [mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn) offers. Under them is what belongs to one mode, such
  as **Lines per Day** for a Summary or **Weeks Shown** for Weeks.
- **Date Range:** **Days To Show**, and **Start Date**: today, tomorrow, the start of the week, a date, or some days from
  today.
- **Hours,** in Grid: the first and the last one shown.
- **Calendars Side by Side:** [lanes](/features/lanes), and in Grid **Viewers Can Turn Lanes On & Off**, which counts for every layout.

A setting that the mode it opens in has no use for says so: "Only in Weeks. Month opens in Full Month."

### One Mode at a Time

A bar at the top of a layout's pages says what you are editing:

**Editing: All of Month · Full Month · Weeks · Day List (1)**

- **All of Month** changes every mode but those with a value of their own. Such a value stands under the setting, as "Day
  List: 10px".
- **One mode,** such as Day List, changes that one alone. The number says how many settings it has of its own here.

Year's page has the bar too: its Dates can begin in another month than its Planner, or show other calendars.

```yaml
month:
  event_gap: 6px # All of Month
  day_list:
    event_gap: 10px # Day List
```

::: tip Agenda May Open on List
A card from before v8 has its values written for List and for Day Cards. Agenda's pages then open on the mode that has them.
:::

### Card Height

First on **Size & Spacing**: **Automatic**, **Fit content**, **Fixed height** or **Maximum height**. Automatic is
[what its tallest layout needs, and on a phone as tall as its days](/features/layout-appearance#without-a-height). See
[Card Dimensions & Scrolling](/features/layout-appearance#card-dimensions-scrolling) for the others.

### Narrow Cards

Also there: how narrow a day may be, and what happens where not all fit. **At Common Card Widths** says what your card draws
on a phone, in a dashboard column, on a tablet and on a wide card. It counts the
[to-do sidebar](/features/todos) where the card opens it for somebody who sees its lists.

Where the preview leaves days out and the card has no **Date Navigation** to page to them, both this page and **How It
Opens** say how many it draws.

### State in Words

Under a setting's name stands where its value comes from:

| Words                                       | Meaning                                            |
| ------------------------------------------- | -------------------------------------------------- |
| **Set**                                     | You set it here. **Reset** beside it takes it back |
| **From Layout Defaults**, **From the Card** | It comes from there                                |
| **Grid Has Its Own: 12px**                  | Under Layout Defaults: Grid doesn't follow this    |
| **Whole Card**                              | One value for every layout                         |
| **Only in List**, **Wide Month**            | Only that one uses it                              |

One without words is at its default.

### Adopting the Layout Format

You can open a card from any earlier version. Nothing is written until you change something, and then the whole card is
written in v8's format and looks as before. **Cancel** or **Undo** leaves it as it was. Comments in your YAML are lost, as
with every card in a visual editor.

A card that says it **Uses a Newer Configuration** was saved by a newer version. Update Calendar Card Pro to edit it.

## 👥 Profiles

A row for each [person, place or thing](/features/people) with its calendars and lists. Press it to open its page, drag it to
move it, or use its **⋮** to duplicate or remove it. The order here is that of the filter and the lanes.

### Adding a Profile

**Add** asks for a name, and offers what Home Assistant has under it: "Link Anna", "Add calendar: Anna". Choose a color and an
avatar, or leave both to the card. A calendar by itself needs no name.

A calendar can be under two profiles. A list can be under one, so it moves. An administrator can also create a new calendar or
list from here.

### A Profile's Page

Everything about one person or one shared space is on one page, under four headings.

| Heading                    | What is there                                                                                                     |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Profile**                | Name, person, [avatar and color](/features/people#name-color-avatar)                                              |
| **Calendar Filter & Lane** | Whether it is in the [filter](/features/header-toolbar#showing-hiding-calendars), and its [lane](/features/lanes) |
| **Who Sees It**            | [Conditions](/features/people#who-sees-a-profile) for everything under it                                         |
| **Calendars & Lists**      | What it holds, each with a page of its own, and **Add a calendar or list**                                        |

### Move & Copy

Move calendars and lists to another profile, show a calendar a second time, or copy one calendar's settings to others. It
shows what will change before it does. If more people would see a calendar than now, it asks first, and a copy never
makes a private calendar public.

### All Calendars & Lists

Everything the card shows on one page. Drag a row into another profile to move it.

## 📅 Calendars

A calendar's page, opened from its profile's:

| Heading                    | What is there                                                                                                                |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **Name & Look**            | Name, color, [label](#per-calendar-labels), text size, and [**Private**](/features/core-settings#keeping-a-calendar-private) |
| **Label & Color by Words** | [Another look](#label-color-by-words) for events with certain words                                                          |
| **Which Events**           | Days of the week, kind, hours, and words to hide or to show                                                                  |
| **Text Replacement**       | [Changing titles](/features/filtering#text-replacement), places and descriptions                                             |
| **Ages & Anniversaries**   | [Where a birth year stands](/features/event-content#birthday-ages-anniversary-counts)                                        |
| **Multi-Day Events**       | How its long events are drawn                                                                                                |
| **Visible Event Parts**    | What its events show on the card                                                                                             |

::: warning Never Show Is Not Private
**Never Show** leaves a place or a description off the card, and a press on the event still shows it. **Private** keeps both to
yourself.
:::

### Label & Color by Words

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_editor_rule.png" alt="One rule open in the visual editor: birthday and party on a line each with Add Words and Use a Pattern below, Match Words set to Anywhere, Label Type to Text or Emoji with a birthday cake as the label, and Color open on Pink, with Calendar Color and Follow Home Assistant above the color swatches and Custom below them" width="400"><br>

**Add Rule**, enter one word or phrase a line, and choose a label, a color or both. The first rule that fits an event counts,
so put the more exact ones first. See [Labels & Colors by Words](/features/filtering#labels-colors-by-words).

Where a calendar is on the card once for each word, as before there were rules, **Fold Into Rules** makes one entry of them.

### Calendar Actions

A calendar's **⋮** on its profile's page can split it, show it twice, move it, and copy its settings and paste them on another
calendar, even on another card. **Remove** is at the foot of its page.

### Split This Calendar

One calendar in two looks, such as all-day events in gray and the rest in blue, or everything with "Shift" apart. Choose how to
split, then a color and a label for each part. Every event is in exactly one of them. It is one step for **Undo**.

## ☑️ To-do Lists

A list has a page too, with its name, color and label, whether it is on [calendar days](/features/todos#on-calendar-days),
**Hide When Empty**, and what its integration allows.

### The To-do Page

Under **Layouts**, once the card has a list: how the [sidebar](/features/todos#the-sidebar) starts and looks, where the
[To-do view](/features/todos#the-to-do-view) is offered, and the [lock](/features/todos#locking-a-wall-tablet) for a shared
tablet.

## 🏷️ Per-Calendar Labels

**Label Type** is what stands before a calendar's events: **Text or Emoji**, **A Tag**, **An Icon**, **An Image**, or
**Several Parts**, one on each line. See [Choosing How a Label Is Read](/features/core-settings#choosing-how-a-label-is-read).

## 🎨 Colors

Every color offers what it can follow, such as the default or your theme, then swatches, then **Custom…** for a color such as
`#e91e63` or `var(--primary-color)`. A swatch follows your theme. The last one opens your browser's color picker.

## 🗂️ Every Setting on Its Page

Each setting is a row with its value. Press it to open it, and **ⓘ** for help.

- **One you have set** stays open.
- **One that needs another** says so: "Appears once the Style is a dot, an icon or an emoji."

## 🔎 Search

It finds settings by name, by what they do, by the words people use for them, and by their YAML name: "12h", "hide past" and `time_24h` all work, and so do "return after 5 minutes" and "8 to 18". A result opens its page at the setting, and **Return to Results** leads back. **Edit Here** changes them
in the list itself.

It searches your profiles and calendars too. **Show YAML Option Names**, under **⋯** beside it, puts each option's name beside
its setting.

## 👆 Pick From Preview

Press it, then press a part of the preview: a date, an event's time, a line. Its page opens at that part. On a phone, tap once
to see what you have, and again to open it.

It is there where Home Assistant shows a preview beside the editor. In some custom container cards the editor can't tell which
card is yours, and leaves it out.

## ↩️ Undo & Redo

They cover everything since you opened the editor, one step at a time. A change made elsewhere meanwhile, such as in the
code editor, starts them over. Outside a text field, Ctrl+Z and Ctrl+Y work too, or ⌘Z
and ⌘⇧Z on a Mac.

## 📋 Stored Settings

Everything this card stores, by where it is: the whole card, each layout, each profile, and full size. Press a line to change
it, open its page or reset it. **Reset All in Grid** clears a layout.

**Kept as Written** lists lines the editor doesn't know. It keeps them.

## ⚠️ Options the Card Ignores

Something in your YAML has no effect where it stands? The overview then has a row for it, and its page says where the option
belongs and moves it there:

```yaml
time_grid:
  toolbar: # ignored here: it is for the whole card
    show: true
```

A name the card doesn't know inside a layout's block, often a typo, is listed too, and so is an option of a profile or a
calendar in the wrong place. Those have no button: correct them in the code editor. A typo at the top
of the YAML isn't found; look for it under [Stored Settings](#stored-settings), where it is kept as written.

## 🔄 Deprecated Options

Five options were removed in v3.0.0. They do nothing, and the editor lists them and can move their values:

| Removed                 | Use instead              |
| ----------------------- | ------------------------ |
| `max_events_to_show`    | `compact_events_to_show` |
| `vertical_line_color`   | `accent_color`           |
| `horizontal_line_width` | `day_separator_width`    |
| `horizontal_line_color` | `day_separator_color`    |
| `row_spacing`           | `day_spacing`            |

`max_events_to_show` did the same on a calendar under `entities`.

## 🌐 Editor Languages

The editor follows Home Assistant's language, or the card's own **Language**.

The editor is available in **15 languages**, and the calendar itself in **41**. Besides English, thirteen are translated in full (Basque, German, Estonian, Italian, Japanese,
Korean, Latvian, Lithuanian, Norwegian Bokmål, Polish, Slovak, Spanish and Swedish), and British English carries only the
strings where it differs from US English.

If yours is not among the 15 the editor is in English, and the card still speaks all 41 supported languages. Translations are
very welcome: see [Translating the Editor](/contributing#translating-the-editor).

**→ [Configuration Options reference](/reference/configuration)** — every option with its YAML name.
