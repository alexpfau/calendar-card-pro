# Actions & Interactions

A press on an event opens it, a press on a day opens that day, and with the [toolbar](/features/header-toolbar) there is
a button to add an event. This page is about those, and about your own actions for a tap or a hold.

While you edit a card or a dashboard, none of this opens or adds anything.

## 🔎 Opening a Day

A press on a day opens it large, inside the card, hour by hour. **← March**, or the year or layout you came from, leads back,
as Escape and the browser's or the phone's Back do.

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.anna
view: month
```

Every card does this. To choose something else:

```yaml
day_tap_action:
  action: day-panel
```

| `action`                                                     | What a press on a day does                                                                    |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `open-day`                                                   | Opens the day. The default                                                                    |
| `day-panel`                                                  | Lists it in the [Day Panel](/features/month-view#the-day-panel), a quick look over the layout |
| `add-event`                                                  | [Adds an event](#tapping-a-day-to-add-an-event) there; the date still opens the day           |
| `navigate`, `perform-action` and Home Assistant's other ones | Runs [with the day you pressed](#running-another-action-from-a-day)                           |
| `none`                                                       | Leaves it to the card's `tap_action`                                                          |

- **Where to press:** the date in List and Day Cards, the day's top in Grid, anywhere on a day in Month and Year. In a small
  month, a day already chosen, or its name over the list, which ends in a small arrow.
- **An event keeps its own press,** and "+2 more" opens the Day Panel, which ends in **Open Day**. In Year it lists only what
  found no room.
- **In Year** a press always opens the day, whatever `day_tap_action` says, but for `day-panel`.
- **The week over the day** shows its seven dates, with a mark for each event and to-do. A press on one opens that day in this one's
  place, and a swipe across the dates pulls in the next week or the one before, and the day turns to the same weekday in it. In lanes the dates stand on a gray strip of their own, over the names.
- **In the day,** ‹ and ›, or a swipe, turn a day at a time, and the day's name picks another date. **Lanes** give each
  [profile](/features/lanes) a place where two or more fit.
- **The way back** is the button before ‹, named after where it leads: "← March" to Month, "← 2027" to Year, "← Grid" or
  "← Agenda". Turn to a day on another page, and it says that
  page's month. On a narrow card it takes the place of the
  mode button, and on the narrowest it is an arrow alone. To turn lanes on or off for an opened day there, do it in the mode
  menu of Grid's Day.

::: warning Cards With a tap_action
A card whose `tap_action` does something keeps it on its days too. To open days there all the same, write
`action: open-day` under `day_tap_action`.
:::

::: details When Something Else Opens
A card too low for a day opens the Day Panel instead, and one with room for a day but not for the week over it leaves the
week out. A day that is open stays while you visit another page and come back,
but is not kept when the dashboard is loaded again.
:::

### Running Another Action From a Day

Home Assistant's own actions can use the day. Write a field in braces, in quotes where a value starts with one:

```yaml
day_tap_action:
  action: perform-action
  perform_action: script.add_shift
  data:
    date: '{date}'
```

| Placeholder | What it holds                                                                                            |
| ----------- | -------------------------------------------------------------------------------------------------------- |
| `{date}`    | The day, such as `2026-12-01`                                                                            |
| `{start}`   | In Grid's hours the quarter hour you pressed, such as `2026-12-01T10:00:00+01:00`. Anywhere else the day |
| `{end}`     | An hour later, or the day after                                                                          |
| `{all_day}` | `false` in Grid's hours, `true` anywhere else                                                            |

To open a page of your dashboard on that day, see
[Starting on the Day in the Page URL](/features/start-date-offset#starting-on-the-day-in-the-page-url).

## ➕ Add Event Button

The toolbar's **+** opens a new event: type a title and press **Add**.

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.anna
toolbar:
  show: true
```

It is there where a calendar on the card [takes new events](#what-each-integration-allows), and adds
[to-dos](/features/todos#adding-events-to-dos) too on a card with lists. `add_event: false` in `toolbar:` leaves it out.

- **The day** is today, or the first one on screen, and the calendar the first that is shown and takes new events. Change
  either before you add.
- **Cancel,** Escape or a press outside adds nothing.
- **Not confirmed yet** means that the connection dropped. Look at the calendar before you add it again.

### Adding to Several Calendars

Check more than one calendar in the form, and each gets a copy, as for a parents' evening both go to. With
[`filter_duplicates: true`](/features/filtering#filtering-duplicate-events) the card shows them as one event. Where one
calendar refuses, the others keep theirs, and **Add** tries that one again.

## 📆 Tapping a Day to Add an Event

With `add-event`, a press on an empty place of a day starts an event there:

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_list_tap_add.mp4#t=0.001" width="740" height="769" loop muted playsinline controls preload="auto" aria-label="Two days of a family's list on a tablet: a tap on Thursday's date opens the popover there with a new event on Thursday at 10:00, Plumber is typed as the title, and Add saves it between the trash collection and Grandma time"></video><br>

```yaml
day_tap_action:
  action: add-event
```

- **In Grid** it begins at the quarter hour you pressed, or lasts all day from the row above the hours. Elsewhere it
  begins at 9:00, or today at this hour.
- **With [lanes](/features/lanes),** it goes into the calendar of the lane you pressed.
- **The date itself** opens the day.

### Drawing an Event in Grid

With `add-event`, you can also draw it: hold an empty place in [Grid](/features/grid-view), drag to where it ends, and let
go. With a mouse, press and drag at once.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_grid_draw.mp4#t=0.001" width="800" height="742" loop muted playsinline controls preload="auto" aria-label="A finger holds an empty spot on Wednesday at 14:15 until a New event block appears, drags its end down to 15:30 and lets go; the popover opens beside the block, Playground is typed as the title and Add saves it"></video><br>

Drag sideways for several days, or in the row above the hours for an all-day event. Escape drops it, and so does
letting go off the card or over the to-do sidebar. On a card with [to-do lists](/features/todos#adding-events-to-dos) the form offers **To-do** too, due where the block starts.

## 🗒️ Tapping an Event

A press on an event opens its [details](#event-details). `event_tap_action` can run one of Home Assistant's actions
instead, or `none`, which leaves it to the card's `tap_action`:

```yaml
event_tap_action:
  action: none
```

### Event Details

They show the whole event: when it is and how it repeats, whose it is, its place and its full description. Where the
calendar allows it, you [change or delete it](#editing-deleting-events) there.

::: warning They Say More Than the Card
The details show the place and the description even where `show_location: false` or `show_description: false` hides them on
the card. To keep a calendar's events to yourself, use
[`private: true`](/features/core-settings#keeping-a-calendar-private): they then read "Private" there too.
:::

An event that [`filter_duplicates`](/features/filtering#filtering-duplicate-events) merged names every calendar it is in.
Press one to open the copy there.

### Holding an Event

`event_hold_action` is the same for a hold. Here a tap expands the card, and a hold opens the event:

```yaml
tap_action:
  action: expand
event_tap_action:
  action: none
event_hold_action:
  action: details
```

With the default, `none`, a hold on an event runs the card's `hold_action`.

### Using the Event's Fields in an Action

Home Assistant's actions can use the event you pressed. Write a field in braces, in quotes where a value starts with one:

```yaml
event_tap_action:
  action: url
  url_path: https://www.google.com/search?q={title}
```

| Placeholder        | What it holds                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------ |
| `{title}`          | Its title, with your [text replacement](/features/filtering#text-replacement)                                |
| `{start}`, `{end}` | Such as `2026-11-03T17:00:00+01:00`, or `2026-11-03` for an all-day event, which ends the day after its last |
| `{all_day}`        | `true` or `false`                                                                                            |
| `{location}`       | Its place                                                                                                    |
| `{description}`    | Its description as plain text, a birthday's `YEAR=` included                                                 |
| `{calendar}`       | The calendar's entity ID                                                                                     |

::: warning An Event's Text Is Not Yours
Anyone who can write into a calendar writes these words. So `{title}`, `{location}` and `{description}` work only where they
can do no harm: under `data`, in a confirmation's `text`, and after the `?` or `#` of an address. An action with one of
them anywhere else doesn't run.
:::

The words of a private event are never passed on. A place or a description you only hid with
`show_location: false` or `show_description: false` is.

`more-info` opens the calendar of the event you pressed in Home Assistant, where a
[private](/features/core-settings#keeping-a-calendar-private) one shows its words.

## ✏️ Editing & Deleting Events

In an event's details, press what you want to change: the title, the time, the calendar, the place or the notes. **Save**
writes it. Everything else, such as **Cancel**, Escape or a press outside, drops it.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_popover_edit.mp4#t=0.001" width="840" height="812" loop muted playsinline controls preload="auto" aria-label="A tap on Grandpa visits on Saturday opens the popover beside it; a tap on its date line opens All day, the start, the end and Repeat, a tap on the start date opens the date picker, Thursday the 22nd is chosen, and Save moves the event to Thursday at the same time"></video><br>

- **A repeating event** asks whether you mean **Only this event** or **This and all future events**.
- **Repeat** offers daily, weekly, monthly and yearly, without an end, a number of times, or until a date.
- **A title you reworded** with [text replacement](/features/filtering#text-replacement) shows as the calendar has it once you
  press it. Only [`private: true`](/features/core-settings#keeping-a-calendar-private) keeps it to yourself.
- **In Grid** you can [drag an event](/features/grid-view#moving-events-by-drag) to another time or day, and
  [a to-do](/features/grid-view#moving-to-dos-by-drag) as well.
- **Where Home Assistant refuses,** the details stay open and say why, and nothing you wrote is lost.
- **An event changed elsewhere meanwhile,** on another phone for instance: **Save** writes what you changed here and leaves the rest as it is there now. If you both changed the same thing, the details name it and ask first: **Save my version** writes yours, **Cancel** goes back. An event that is gone, or moved outside the dates the card checks, about a month either way, isn't saved. Nor is anything saved where the calendar gives no clear answer within 15 seconds, or where you press **Cancel** while it is still asked: what you wrote stays, and you can try again.
- **A series changed elsewhere:** before it saves a change to all future events, the card asks Home Assistant whether the series still repeats as it did when you opened it. If its repeat rule was changed meanwhile, or the event is gone, or no answer comes within 15 seconds, nothing is saved and the details say so.
- **A series changed earlier:** from some dates, changing all future events in Home Assistant's Local Calendar removes other dates of the series: from the first date of a series you have since changed from a later date on or on single dates, from the first date of such a change, and from a date you changed on its own. Where the card recognizes this, it saves nothing and says so, and you can change **Only this event** instead. It can't recognize every case: it looks at 13 months before and after the date, up to five years where the series ends later, and not at all where every date was changed on its own.
- **Deleted is deleted.** The card asks first, and can't bring it back.

### What Each Integration Allows

That is up to where the calendar comes from. The card offers only what it can do:

| Integration                                    | Add | Edit | Delete |
| ---------------------------------------------- | --- | ---- | ------ |
| Local Calendar                                 | Yes | Yes  | Yes    |
| Google Calendar                                | Yes | No   | Yes    |
| CalDAV, iCloud included                        | Yes | No   | No     |
| Calendars to read only, such as a holiday feed | No  | No   | No     |

::: tip Changing & Deleting CalDAV Events
The custom integration [CalDAV Complete](https://github.com/ivenos/ha_caldav) can do all three for CalDAV calendars. Its
calendars are entities of their own, so the card needs those under `profiles`.
:::

::: details Checking What a Calendar Declares
In Home Assistant, find the calendar in **Settings → Tools → States** and read `supported_features`: 1 is adding, 2
deleting and 4 changing, added together, so 7 is all three.
:::

### Moving to Another Calendar

Pick another calendar in the details and save. The card adds the event there, then deletes it here. This calendar must
allow changing and deleting, and the other adding.

::: warning If the Event Is in Both Calendars Now
It was added there, but couldn't be deleted here. Don't move it again: look at both, and delete the one you don't need.
:::

::: details What Doesn't Come Along

- Guests, reminders and a tentative status stay behind.
- Moving a series brings back single dates you had deleted.
- A series with a date you changed on its own, from the date you move on, isn't moved whole, since that date would then
  stand in both calendars. The card says so, and you can move **Only this event**. It looks as far as for
  [a series changed earlier](#editing-deleting-events).
- A part of a series you changed from a later date on stays in its calendar. Move it from its own first date.
- A series that ends after a number of times can't move whole. Give it an end date first.

:::

### Narrowing What the Popover Offers

On a tablet in the hall, events may be read and not changed:

```yaml
allow_event_edit: false
allow_event_delete: false
```

`allow_event_edit: false` stops dragging too. Neither can allow what the calendar doesn't. For to-dos see
[Locking a Wall Tablet](/features/todos#locking-a-wall-tablet).

### When the Card Leaves Them Out

An event opens to be read only where changing it could go wrong: one merged from several calendars, one of a
[private calendar](/features/core-settings#keeping-a-calendar-private), one whose calendar
[doesn't answer](/features/performance#when-a-calendar-fails-to-load), and one a calendar sends without an ID.

## 💬 The Event Popover

Details and new events open in the card's own popover, beside what you pressed, or from the bottom on a phone. Most of its
words are Home Assistant's and follow your profile's language, not the card's `language`.

### Choosing a Time

Press the time of an event or a to-do, and the card's time picker opens: press the hour, press the minute, then **Done**.

- **Type it instead:** the time at the top is a field. `1430`, `14:30`, `2:30 pm` and `9` all work, and so does any minute, in your
  language's digits and words too.
- **An end before the start,** such as 01:00 for a party from 22:00, is on the next day. The picker says so, and how long the event then lasts.
- **Done**, Return and a press outside take the time you chose. **Cancel**, Escape and Back leave it as it was.

### Minute Steps

`minute_step` is which minutes the picker offers: every fifth, or every `1`, `10`, `15` or `30`. Any other can still be typed.

```yaml
minute_step: 15 # default: 5
```

At `1`, every fifth minute is there to press, and **−** and **+** beside the time move it by one.

### Maps & Locations

A place that names one of your Home Assistant zones, or a town, has a small map under it, from Home Assistant 2026.10 on.
Any other has a pin, unless it is only a web address, such as a video call. A press on the map or the pin searches for the
place in Google Maps.

::: info What Leaves Your Home
To find a town, your browser asks [Open-Meteo](https://open-meteo.com) when you open such an event, and keeps the answer for a
month, or a week if there was none. It sends the town's name and nothing else of the event, and Open-Meteo sees your public
IP address. A street, a number, or an event of a
private calendar is never sent.
:::

::: details Which Places Are Found
A name of up to four words, without digits. Near home a town needs 5,000 people, and further away a city a million, or its
country after a comma: `Salzburg, Austria`. A zone is found by its name, and its radius sets how much the map shows.

The browser keeps up to 300 answers. It may ask twice for a name, once in your language and once in English, again an hour
after Open-Meteo couldn't be reached, and each time where it may not store anything.
:::

### Links

Web addresses in the description and the place are links, each opening in a new tab. A press beside one edits the field.
From the keyboard, **Edit** before the text does.

## 🔗 Links in Events

With `open_links`, a web address in an event's place or description is a link on the card itself, such as a video call:

```yaml
show_description: true
open_links: true
event_tap_action:
  action: none
```

It needs `none` for a press on an event, as here, and no `event_hold_action`, since an event that opens has its links in its
details. Lists have such
links, in Agenda and Month. Grid's events don't.

## 👆 Custom Tap & Hold Actions

`tap_action` and `hold_action` are for the card as a whole:

```yaml
tap_action:
  action: navigate
  navigation_path: /lovelace/calendar
hold_action:
  action: refresh
```

### Available Actions

The card has six of its own:

| `action`    | What it does                                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------ |
| `expand`    | Unfold and fold a [compact list](#expandable-calendar-card)                                            |
| `refresh`   | Load the events again now                                                                              |
| `add-event` | Open a new event on the day you pressed                                                                |
| `reset`     | Undo what was chosen on this device, as [the button](/features/header-toolbar#resetting-the-card) does |
| `overlay`   | Open the card [full size](#opening-the-card-full-size)                                                 |
| `back`      | Go back to the page before this one                                                                    |

And it takes [all of Home Assistant's](https://www.home-assistant.io/dashboards/actions/):

| `action`         | What it does                                       | With                               |
| ---------------- | -------------------------------------------------- | ---------------------------------- |
| `more-info`      | Open an entity's dialog, else the first calendar's | `entity`                           |
| `navigate`       | Go to a page of Home Assistant                     | `navigation_path`                  |
| `url`            | Open a web page                                    | `url_path`                         |
| `perform-action` | Run an action, such as a script                    | `perform_action`, `data`, `target` |
| `toggle`         | Turn something on or off                           | `entity`                           |
| `assist`         | Open Assist                                        | -                                  |
| `fire-dom-event` | For add-ons such as browser_mod                    | whatever they need                 |
| `none`           | Nothing                                            | -                                  |

In the visual editor they are all on **Taps & Refresh**.

### Going Back From a Tap or Hold

`back` returns to the page you came from. Where there is none, as on the first page a tablet shows, it opens the first view
of this dashboard, or the one you name:

```yaml
hold_action:
  action: back
  navigation_path: /lovelace/home
```

### Refreshing From a Tap or Hold

`refresh` asks every calendar again now. The spinner in the corner turns, and then shows a check, or an alert where a
calendar didn't answer.

### Resetting From a Tap or Hold

`reset` works without the button too, so a shared tablet can be put back with a hold.

## 🖥️ Opening the Card Full Size

A small card on a dashboard, and a press away the whole week, fullscreen:

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_overlay.png" alt="A wall tablet whose two-day Family list has opened full size over the dimmed dashboard: Grid on a week from Wednesday, October 21 to Tuesday, October 27, each event in its calendar's color with the family's faces, the layout switcher with Grid selected, and a red Close button at the end of the top row"><br>

```yaml
tap_action:
  action: overlay
```

The toolbar has a [button for it](/features/header-toolbar#opening-the-card-full-size) too, off by default. What full size
opens with goes under `overlay`:

```yaml
overlay:
  view: month
  views: [agenda, month]
  month:
    mode: weeks
```

| Option                   | Type   | Default     | Description                                                                                       |
| ------------------------ | ------ | ----------- | ------------------------------------------------------------------------------------------------- |
| `overlay → view`         | string | `time_grid` | The layout it opens in: `agenda`, `time_grid`, `month` or `year`                                  |
| `overlay → views`        | list   | all         | The layouts its switcher offers                                                                   |
| `overlay → days_to_show` | number | `7`         | Days shown in Agenda and Grid, whatever the card shows                                            |
| `overlay → size`         | string | `panel`     | `panel`, with the dashboard around it, or `screen`, edge to edge. A phone always takes the screen |

- **It is the same card,** with its calendars, title and colors. Most other options under `overlay` replace the
  card's own there. The card's height, number of days and compact limits stay behind.
- **To-do settings can't differ there.** A `todos`, `todo_lists` or `profiles` under `overlay` does nothing. To
  [lock to-dos](/features/todos#locking-a-wall-tablet), lock them on the card.
- **It opens on the day you pressed,** or else where the card is.
- **It has a toolbar** with **Close**, the arrows, and the layouts where there are several. `overlay → toolbar` turns them off,
  and **Close** stays. The
  other controls are as on the card; to have one at full size alone, write it there.
- **A press on a day** opens the day, and on an hour in Grid adds an event, whatever the card's `tap_action` is. A
  `day_tap_action` of the card counts here too, and one under `overlay` wins. For days
  that do nothing, give both `tap_action` and `day_tap_action` the action `none` there.
- **Close it** with **Close**, Back, Escape or a press beside it.
- **Each device remembers** the layout it was in and how that was drawn: the mode, the number of days or weeks, lanes, and
  a List's columns. What you hide with the filter there, or change in the to-do sidebar, is gone when you close it.

In the visual editor these are on [**Full-Size Settings**](/features/editor#full-size-settings). The story
[Small Card, Big Picture](/guide/small-card-big-picture) builds a card around it.

## 🖱️ Hover & Press Feedback

What the mouse is over is shaded, and what you press more so, as on Home Assistant's own cards. Some touch screens report a
mouse, and the shade then stays after a press. Turn either off:

```yaml
hover_highlight: false
press_animation: false
```

The keyboard's focus ring always shows.

## 🔄 Expandable Calendar Card

A [List](/features/list-view) can show a few events and unfold with a press:

```yaml
agenda:
  list:
    compact_events_to_show: 5
tap_action:
  action: expand
event_tap_action:
  action: none # so that a press on an event unfolds it too
```

Unfolded, every compact limit is off, a calendar's own included. Nothing on the card says that more is waiting, so tell
people, or use the [Summary](/features/summary-view), which counts the rest. See
[Compact Mode & Event Limits](/features/list-view#compact-mode-event-limits).

`expand` does nothing in the other layouts.

## ⌨️ From the Keyboard

Everything a press does works without a mouse.

- **The first Tab** finds **Skip to events**, or **Skip to to-dos** in the To-do view: past the toolbar and the sidebar, to what
  the card is about.
- **Tab** goes from event to event, and to each day's date. A month, a year, Grid's row of dates and the week over a single
  day are one stop each, where the arrows move.
- **Enter** or **Space** does what a press does, and **Shift+Enter** on an event what a hold does. In a wide month and a year,
  Space lists the day.
- **The card's own `tap_action`** has a stop of its own near the start of the card, and its `hold_action` the next one. That
  button shows only while the keyboard is on it, and only where the toolbar has none for the same.
- **On an opened day** Tab finds an add button too, where the toolbar has none and a press on the day adds.
- **Escape** closes one thing at a time: a menu or an event, then a day, then full size. So does your browser's Back, but
  for a menu over the card itself.
- **A screen reader** finds the days as a region named by the card's title or its layout, and each day in Agenda as a heading
  with its whole date. It hears a day as it opens, and who is hidden after a press on the filter. A card nobody touches says
  nothing. A card in another [`language`](/reference/configuration#opening-switching) than the dashboard's has its own words
  read in it, and its events in the dashboard's.

**→ [Actions in the configuration reference](/reference/configuration#actions)**, and
[Full Size](/reference/configuration#full-size).
