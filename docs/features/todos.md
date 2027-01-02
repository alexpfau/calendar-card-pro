# To-dos

The card shows Home Assistant's to-do lists with your calendars: on the days they are due, in a sidebar beside the
calendar, and in a view of their own. You check off, add and edit them there.

## ☑️ Adding To-do Lists

Put each list under the [person or place](/features/people) it belongs to:

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_todos.mp4#t=0.001" width="740" height="463" loop muted playsinline controls preload="auto" aria-label="A family wall card with a lane for each person: a to-do is checked off in the sidebar and shows as done on its day, a new one is added on Thursday, Anna's to-do is dragged into Home's lane, and the card switches to Grid and then to the To-do view, on Scheduled and then on Home's list"></video><br>

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - name: Anna
    person: person.anna
    calendars:
      - calendar.anna
    todo_lists:
      - todo.anna_chores
  - name: Home
    avatar: mdi:home
    todo_lists:
      - entity: todo.groceries
        name: Groceries
        show_in_calendar: false # no dates worth showing
```

In the visual editor, use **Add a calendar or list** on a profile's page. A list needs Home Assistant 2023.12 to show and
2024.1 to be changed. It can stand under one profile only.

### Putting a List With a Calendar

A list shares what its profile has: Anna's chores have her color, avatar, [lane](/features/lanes) and button in the
[filter](#hiding-lists-with-the-filter), and are shown to [whoever sees her calendars](/features/people#who-sees-a-profile).
A list for everybody, such as groceries, has a profile of its own.

What a list can have of its own:

| Option                          | Type           | Default               | Description                                                                                                                        |
| ------------------------------- | -------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `todo_lists → name`             | string         | Home Assistant's      | What the card calls it                                                                                                             |
| `todo_lists → color`            | string         | the profile's `color` | Its circles and name                                                                                                               |
| `todo_lists → label`            | string or list | -                     | An icon, emoji, picture or text before its to-dos, as a calendar's [`label`](/features/core-settings#choosing-how-a-label-is-read) |
| `todo_lists → label_type`       | string         | derived from `label`  | `none`, `text`, `icon`, `image` or `tag`                                                                                           |
| `todo_lists → label_icon_color` | string         | -                     | Color of an icon there                                                                                                             |
| `todo_lists → show_avatar`      | boolean        | `true`                | Put its profile's avatar before its to-dos                                                                                         |
| `todo_lists → show_in_calendar` | boolean        | `true`                | Show its to-dos [on calendar days](#on-calendar-days)                                                                              |
| `todo_lists → text_scale`       | number         | `1`                   | Size of its to-dos on calendar days                                                                                                |
| `todo_lists → hide_when_empty`  | boolean        | `false`               | Take it off the card while nothing is open                                                                                         |

### Hiding an Empty List

With `hide_when_empty: true`, a list such as groceries takes no room until there is something on it. **+** still offers
it, its first to-do brings it back, and what was checked off stays under **Completed**.

### Showing a List Under Conditions

A list follows its profile's `visibility`, so one card can show each person their own to-dos. To show one list to fewer
people than the calendars beside it, give it a profile of its own. See
[Who Sees a Profile](/features/people#who-sees-a-profile).

## 📅 On Calendar Days

A to-do with a due date stands on its day among the events, in every layout but Year, with a circle to check it off. One
without a time comes after the all-day events. Times are written as those of events, by `time_24h` and
`time_two_digit_hours`.

- **Overdue** to-dos are counted on today, such as "⊙ 2" beside the date. A press opens them all. In a narrow column of a
  month the date comes first: the count goes, then the mark. In the Day Panel, the
  arrow at the top leads back to the day, as Escape and your browser's Back do.
- **Completed** ones stay on their day, dimmed. `todos → show_completed: false` hides them.
- **A long title** follows `title_max_lines` and [`scroll_long_titles`](/features/event-content#scrolling-long-titles) in
  List and Day Cards, as an event's does. In Grid it stays on one line, and scrolls where a timed event's does.
- **In Grid,** a to-do with a time stands [beside the events](/features/grid-view#overlapping-events) of its hour, or is
  counted in the "+2" there. One outside the hours shown is counted over them.
- **On the small lines** of Month and Grid, a mouse can press the circle. A finger opens the to-do, and checks it off there.
  Where Grid shows the circle alone, a mouse opens the to-do from the sidebar or the To-dos view.
  ::: details When a To-do Shows Twice
  Some integrations, such as Todoist and Habitica, put their tasks on a calendar as well. `show_in_calendar: false` on the
  list leaves the days to that calendar. The visual editor points it out where it can tell.
  :::

### The Day Line

In List and Day Cards, a thin line joins a day's events and to-dos on a card with lists. `day_line: false` leaves it out,
for the card or [for one layout](/features/layouts#per-view-options).

### In a Profile's Lane

With [lanes](/features/lanes), a list's to-dos stand in its profile's lane, and a profile with lists alone has a lane of
its own, after the calendars'. With `lane: false` on the profile they are everybody's, and run
[across all the lanes](/features/lanes#across-all-lanes). To keep a list off the days,
set `show_in_calendar: false` on it.

With [`day_tap_action → action: add-event`](/features/actions#tapping-a-day-to-add-an-event), a press in a lane of lists alone
adds a to-do for that day.

## 🗂️ The Sidebar

Beside the calendar, every list with its next to-dos, from 720 pixels of width on:

```yaml
view: month
todos:
  sidebar: open
```

| Option                          | Type    | Default | Description                                                                                                      |
| ------------------------------- | ------- | ------- | ---------------------------------------------------------------------------------------------------------------- |
| `todos → sidebar`               | string  | `auto`  | How it starts: `open`, `closed`, or `auto`, open where it leaves the calendar enough room, and never beside Year |
| `todos → sidebar_mode`          | string  | `lists` | What it starts on: `lists`, or `today` for what is overdue, due today and coming up                              |
| `todos → sidebar_min_rows`      | number  | `1`     | Fewest to-dos each list keeps in view, `1` to `10`, before the sidebar scrolls                                   |
| `todos → sidebar_list_switcher` | boolean | `false` | A row of avatars to [show one list at a time](#the-list-switcher)                                                |
| `toolbar → todos`               | boolean | `true`  | The button that opens and closes it                                                                              |

- **Today** and **Lists** are at its top; a swipe across the sidebar changes between them.
- **"+2 more"** opens the rest of a list in a panel.
- **A list's name** opens it in the [To-do view](#the-to-do-view), and the **+** beside it adds to it.
- **An orange dot** says something is overdue while the to-dos are closed: on the sidebar's button, or on **To-do** in the
  layout switcher where that button isn't drawn, as on a phone.
- **Each device remembers** whether it is open, and on what. Open it again, and it is scrolled to where you left it.
- **Its button is there in every layout** on a card of 720 pixels or more.
- **The calendar gets what is left.** Grid and Day Cards may show fewer days beside it, and Month may turn
  [narrow](/features/month-view#the-narrow-month). Where the card alone has room for the `min_days_to_show` of Grid or Day
  Cards, they keep that many beside it and scroll sideways, with part of the next day in view. Where it has none, their
  `min_days_fallback` decides, with the sidebar open or closed. Close it, and the days and the page are as they were.
- **`auto` opens it** in Month from about 1,000 pixels, or 1,200 where the month's own list stands beside it, and beside
  Day Cards and Grid where three days stay in view. `open` opens it wherever it fits. Either counts without the toolbar too.
- **Where opening it leaves a mode no room,** as Full Month on a card of 800 pixels, a message at the foot of the screen says
  which mode comes back once the lists are closed, for as long as that is so. The [mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn)
  goes on offering it, and picking it closes them. Year's Planner stays, and its days
  [scroll sideways](/features/year-view#on-a-narrow-card).

### The List Switcher

With several lists, each has only a row or two. `sidebar_list_switcher: true` adds a row of avatars: press one to see that
list alone, and **All** to see every list again. A swipe goes on to the next. The calendar stays as it is, where a
[chip](/features/header-toolbar#showing-hiding-calendars) hides a profile on the whole card.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_list_switcher.mp4#t=0.001" width="800" height="389" loop muted playsinline controls preload="auto" aria-label="A wide card with the to-do sidebar beside three days in Columns: under Lists, a row of avatars for All, Anna, Ben, Household and Shopping stands above the lists, each cut to one to-do; a tap on Shopping shows its five to-dos alone and grays the other avatars, a swipe across the sidebar moves to Household's five, and a tap on All brings every list back"></video><br>

### A Profile With Several Lists

If Anna has two lists and somebody else has one too, hers stand together under her name, and each to-do says which list
it is from. **+** asks **Which list?** The list switcher shows her lists one under the other.

### Sidebar Width

Drag the sidebar's edge; with a finger, hold it first until it lights up. A double click, or the toolbar's
[reset](/features/header-toolbar#resetting-the-card), brings back the card's own width. Each device keeps its own.
`sidebar_width` says where it starts, in pixels from 180 to 440:

```yaml
todos:
  sidebar_width: 340
```

### Density & Text

`compact` fits more to-dos. Each size and color can be set on its own too:

```yaml
todos:
  sidebar_density: compact
  sidebar_list_name_font_size: 15px
```

They are in the [reference](/reference/configuration#to-dos), and in the visual editor under **To-do**, in **Text &
Spacing**. To-dos on calendar days are as large as the events there.

## 📋 The To-do View

The lists instead of the calendar, for working through them. Press **To-do** in the layout switcher, or let the card
start there:

```yaml
view: todos
```

| Page          | What it shows                                                         |
| ------------- | --------------------------------------------------------------------- |
| **Today**     | What is overdue, then today: any time, morning, afternoon and tonight |
| **Scheduled** | Everything with a date: the next seven days, then by month            |
| **All**       | Every list with its next to-dos                                       |
| **Completed** | What was checked off, newest first                                    |
| **My Lists**  | Each list on a page of its own                                        |

On a wide card the pages are beside the to-dos; on a narrow one they are in a menu under the title. The view
opens on **All**, and then where this device was last. **Today** and **Scheduled** need a list that keeps dates.

- **A press on a to-do** lets you [edit it where it is](#editing-in-place). **ⓘ** opens its details.
- **Add to-do** is at the end of every list and every part of today. The toolbar's **+** adds to the list you are on.

### Today in Sections

**Add to-do** under **Morning** makes one for 9:00, under **Afternoon** for 12:00 and under **Tonight** for 17:00, or for the
next full hour once that has passed. Where that part of the day has none left, it asks for the time. **Any Time** adds one for today without a time. What was due earlier today says
"9:00 has passed", and counts as overdue from tomorrow.

### Scheduled & Completed in Sections

**Completed** can tell when something was checked off only where the list says so. Local To-do, Google Tasks, iCloud and
CalDAV do; the rest is under **No Completion Date**. Where no list says so, they stand list by list.

**Clear** deletes everything completed on that list, whatever part of the page it is in, after asking.

### To-dos Per List in All

`all_min_rows` sets how many each list shows before "+2 more", from `1` to `10`. A card with a height of its own shows more
where there is room.

```yaml
view: todos
todos:
  all_min_rows: 3
```

### Sorting a List

**Sort by** at the top of a list's page offers **Due date**, **Alphabetical** and, on a list that
[can be reordered](#drag-drop), **Custom order**, the one you make by dragging. `todos → default_sort` is where lists start: `due_date`, `alphabetical` or `custom`. Each
device remembers the choice for each list.

### Notes Under the Title

Notes show under a to-do, up to eight lines, or two under **All**. On a tablet everyone can read, `todos → show_notes: false` keeps them in its
details.

### Without a To-do View

`views` lists what the card offers. Leave `todos` out, and to-dos stay on their days and in the sidebar:

```yaml
views: [agenda, month]
```

A to-do without a due date is then in the sidebar alone, so a phone doesn't show it.

### The To-do View Full Size Only

A small card can leave the view to [full size](#opening-the-card-full-size):

```yaml
views: [agenda, month]
overlay:
  views: [agenda, month, todos]
tap_action:
  action: overlay
```

In the visual editor it is **Offered On**, on the **To-do** page.

## ➕ Adding Events & To-dos

On a card with lists, the toolbar's **+** adds both: choose **Event** or **To-do** at the top of its form. It remembers
what you added last.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_add_todo.png" alt="A wide grid beside the to-do sidebar with the add form open on To-do next to Thursday: Buy flowers, due tomorrow at 9:00 on Anna's list, with Priority and Assigned to below, and the same to-do already drawn on Thursday at 9 with Anna's face"><br>

From an hour pressed or a length drawn in Grid, or a day with [`day_tap_action → action: add-event`](/features/actions#tapping-a-day-to-add-an-event),
the to-do is due then. Switching between the two keeps the title, the notes and the day.

Web addresses in a to-do's notes become links once you leave the field. A press beside one edits the notes again.

### Adding From a List

**Add to-do** at the end of a list opens a line right there. Type a title and press **Return** to add it and go on with
the next. Under the title:

- **Add Date** offers **Today**, **Tomorrow**, **This Weekend**, **Next Week** and a calendar, and
  **No date** takes it away. With a date there is a time.
- **Priority** and **Assigned to**, where the card [uses them](#assignees-priority).
- **ⓘ** opens the whole form, with what you typed.

You see only what the list [can keep](#what-each-list-can-do). What you typed stays until you add it or press **Cancel** or Escape.

## ✅ Checking Off & Editing

A press on the circle checks a to-do off, and another within 3 seconds takes that back. From the keyboard you have
up to 30, as long as you stay on the circle. It then moves to **Completed**, once
you have left the list alone for a moment.

A press on the title opens its details: change its title, notes, due date or list, or delete it. **Save** writes it.

Web addresses in the notes are links there, each opening in a new tab. A press beside one edits the notes. From the
keyboard, **Tab** reaches an **Edit** button that does the same.

### Editing in Place

In the To-do view, a press on a to-do edits it where it is. A press anywhere else saves, as does **Return** in the title. **Escape** drops what you
changed. In the notes, **Return** starts a new line. What is completed, or can't be changed, opens its
details instead.

A web address in the notes opens in a new tab here too. A press beside it edits.

::: details When a Change Does Not Save

- **Not saved** says why Home Assistant refused it.
- **Not confirmed yet** means that Home Assistant didn't answer for 15 seconds, or took the change but doesn't show it in
  the list. The card doesn't try again, so look at the list before you do.
- Some lists hear of changes made in other apps only every few minutes. Until then the card shows what Home Assistant
  last knew.
- A repeating to-do from Todoist or Habitica comes back open, with its next date, once it is checked off. A repeating
  reminder from iCloud, or from a CalDAV server such as Nextcloud, ends instead, wherever in Home Assistant you check it
  off: that completes the whole series.

:::

## 🔒 Locking a Wall Tablet

On a shared tablet, everyone can check things off without changing or deleting them by accident:

```yaml
todos:
  allow_edit: false
  allow_delete: false
```

| Option                 | Type    | Default | Description                                                |
| ---------------------- | ------- | ------- | ---------------------------------------------------------- |
| `todos → allow_edit`   | boolean | `true`  | Whether a to-do can be changed                             |
| `todos → allow_delete` | boolean | `true`  | Whether a to-do can be deleted, and completed ones cleared |

Adding and checking off always stay. Moving a to-do to another list needs both, and
[dragging one in Grid](/features/grid-view#moving-to-dos-by-drag) needs `allow_edit`.

Write `false` without quotes: with `'false'` nothing is locked. The lock counts at
[full size](/features/actions#opening-the-card-full-size) too, and can't be set for full size alone.

::: warning Not Access Control
Whoever can edit the dashboard can take the lock off, and Home Assistant's own to-do page still changes the lists.
:::

## 👥 Assignees & Priority

With two profiles or more, a to-do can be given to one or several of them, whoever's list it is on, and it shows their
faces. It can have a priority too: **Low** `!`, **Medium** `!!` or **High** `!!!`. Both are in a to-do's details
and under **Add to-do**, where **None** takes them away.

```yaml
todos:
  assignees: false # neither, unless you turn priority on
  priority: true
```

| Option              | Type    | Default          | Description                                                     |
| ------------------- | ------- | ---------------- | --------------------------------------------------------------- |
| `todos → assignees` | boolean | `true`           | Whether to-dos can be assigned                                  |
| `todos → priority`  | boolean | from `assignees` | Whether they take a priority. Unset, where they can be assigned |

- **One check-off is for everybody on it.** Where each has to do it, give each a to-do.
- **The [filter](#hiding-lists-with-the-filter) follows them:** hide Ben, and what only he has to do is hidden, on every
  list.
- **Only lists that keep notes** can have either, since that is where the card writes them.

::: details What Is Written in the Notes

- One line at their end, such as `CCP-META/1: assignee=anna,ben; priority=high`. The card hides it, and other apps show
  it as text. If you delete it there, nobody is assigned.
- The names are the profiles' `id`s. A card made by the visual editor has them. In YAML without them, renaming or moving a
  profile can leave its to-dos with somebody else, so [write an `id`](/features/people#adding-a-profile).

:::

## 🧩 What Each List Can Do

It depends on the integration, and the card offers only what a list can keep:

| The list takes       | What the card offers                                 |
| -------------------- | ---------------------------------------------------- |
| New to-dos           | **+** and **Add to-do**                              |
| Changes              | The circle, and editing                              |
| Deleting             | **Delete**, and clearing completed ones              |
| A new order          | [Dragging](#drag-drop) within the list               |
| Due dates, and times | A date, and a time                                   |
| Notes                | Notes, [assignees and priority](#assignees-priority) |

Local To-do takes all of it. A shopping list may keep titles alone. A list that can't be changed has a lock where its
circles would be. A list's page in the visual editor says what it takes, under **What This List Can Do**.

::: details Checking It in Home Assistant
**Settings → Tools → States** shows the list's `supported_features`, a sum of what it takes: `1` new to-dos, `2` deleting, `4`
changes, `8` a new order, `16` due dates, `32` times and `64` notes. Without the attribute it takes nothing.
:::

A list Home Assistant can't reach says **Unavailable**. The sidebar's **Lists** and the list's own page show what it last had,
but its to-dos are missing from the days, **Today** and **Scheduled** until it is back.

## 🔀 Moving a To-do

Pick another **List** in its details and press **Save**, or [drag it there](#drag-drop). The card adds it to the new
list and deletes it from the old one only once the new list shows it, so if anything goes wrong, you have it twice and
never lose it. It tells you beforehand what the new list can't keep. Reopen a completed one first.

::: details When a Move Stops Partway

- **Couldn't move it. Nothing changed.** Home Assistant refused, or somebody was just changing it.
- **… didn't confirm a copy.** The new list showed none within 15 seconds. One may still turn up, beside the original.
- **A copy was added …** or **changed during the move.** The message says whether the
  original is still there. Where it wasn't confirmed, look at both lists before you delete one.
- What Home Assistant doesn't show, such as subtasks in the service's own app, may not come along, and a repeating to-do
  may stop repeating.

:::

## ✋ Drag & Drop

In the To-do view and the sidebar's **Lists**, drag a to-do to another place in its list, or onto another list. With a
finger, hold it for half a second first.

- **Within a list,** dragging makes your **Custom order**. Sorted by due date, only to-dos without a date can be moved,
  and sorted by title none. The list must take a new order, as Local To-do and the Shopping List do.
- **From the keyboard,** Alt with an arrow key picks a to-do up, the arrows move it, and Enter drops it.
- **In Grid,** a to-do can be dragged to [another day or time](/features/grid-view#moving-to-dos-by-drag).
  The other layouts don't drag.

## 🔎 Searching To-dos

The toolbar's [search](/features/header-toolbar#searching-the-card) finds to-dos by title and notes, beside events: is milk
on a list already? The one you pick is shown where it stands. Lists the filter hides are not searched.

## 🙈 Hiding Lists With the Filter

A list shares its profile's button in the [calendar filter](/features/header-toolbar#showing-hiding-calendars), so one
press hides Anna, her events and her to-dos, on this device. To hide only her events or one of her lists, open her name in
the filter's menu.

What is hidden is hidden everywhere: days, sidebar, To-do view, counts and search.

## 🖥️ Opening the Card Full Size

At [full size](/features/actions#opening-the-card-full-size) the card has the same lists, with the same locks. It opens on
To-dos if the card was there, and has the sidebar where there is room.

## 🛒 A Card of To-do Lists Alone

With lists and no calendars, the card is its To-do view:

```yaml
type: custom:calendar-card-pro
config_version: 8
title: Shopping
profiles:
  - name: Groceries
    todo_lists:
      - todo.groceries
```

To start one, pick a list under **By entity** in Home Assistant's **Add Card** and choose **To-dos**. That needs Home
Assistant 2026.6 or later.

**→ [To-dos in the configuration reference](/reference/configuration#to-dos)** — every option.
