# Small Card, Big Picture

Anna, Ben and their baby son Leo, the invented family of [the Family Hub](/guide/family-calendar), keep their calendar in a narrow column of the dashboard they already have, beside the lights and the heating. It shows the next three days with the family's to-dos on them, switches to any layout or to the lists where it sits, and one tap opens the same card full size, on the four weeks from this one with the to-do sidebar beside them.

## 🖼️ See It

The card in use on a tablet's dashboard, then three stills: the card in its column, full size on a tablet, and full size on a phone.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/journey_small_card.mp4" poster="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/journey_small_card_poster.jpg" width="800" height="500" loop muted playsinline controls preload="metadata" aria-label="A tablet dashboard with the small card in a narrow column, listing the next three days: a finger switches it to Month, the four weeks from this one, where each day has a colored capsule under its number and Monday's events are listed under the weeks, and taps Family lunch, whose popover shows its time, that it repeats every 4 weeks and Anna's, Ben's and Leo's calendars; then it presses Open Full Size, and the card opens over the dashboard on the same four weeks, with a chip for each calendar; it taps +2 more on Saturday, October 31, and the whole day opens in a panel; it taps Call Clara there, one of the two the day had no room for, whose popover opens above the panel, and Escape returns to the day; it taps Thursday's zoo trip, whose popover shows London on a small map; it switches to Grid, the week on the hours; and it closes full size and switches the small card back to List"></video><br>

Switch to Month and tap an event, open the coming weeks full size, open a busy Saturday and an event it had no room for, see the zoo trip on a map, switch to Grid, and close it again.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_small_card.png" alt="The same narrow card twice in a dashboard column: as a list of the next three days with the family's faces and colors and ringed to-dos among the events, under a lean toolbar of a layout switcher with a To-dos view, an Open Full Size button and arrows, and switched to Month on the four weeks from this one, where each day has a colored capsule under its number and Monday's events and its to-do are listed under the weeks" width="800"><br>

In a dashboard column: the next three days as a list, and the same card switched to Month, with the chosen day's events under the weeks.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_small_card_full_size.png" alt="A wall tablet with the card opened full size over the dimmed dashboard in Month on the four weeks from this one, a to-do panel on its left, to-dos and an overdue badge in the day cells, and the zoo trip on Thursday open in its popover with its time, its repeat, London on a small map and the calendars of Ben and Leo" width="800"><br>

A tap opens it full size, on the four weeks from this one, with a chip per profile, add and search. A tap on the zoo trip opens it, with London on a map.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_small_card_phone.png" alt="A phone with the card opened full size over the whole screen in Month: the four weeks from this one with a capsule under each day, and Monday's events and its to-do listed under them with an overdue badge, under an icon switcher with Month selected" width="390"><br>

On a phone, full size covers the screen, and Month lists the chosen day's events under its weeks.

## 📋 Copy the Card

Replace the `calendar.*` ids with your own calendars, each `name` with what its chip should say, each `person.*` avatar with someone from **Settings → People**, and each `todo.*` with a to-do list of your own.

```yaml
type: custom:calendar-card-pro
title: Family
days_to_show: 3
event_gap: 4px
filter_duplicates: true
duplicate_accent_color: '#ffb74d'
tap_action:
  action: overlay
toolbar:
  show: true
  legend: false
  add_event: false
  refresh: false
  search: false
  overlay: true
overlay:
  view: month
  toolbar:
    legend: chips
    add_event: true
    search: true
todos:
  show_completed: false
month:
  event_gap: 4px
  start: week
  weeks: 4
config_version: 7
profiles:
  - id: anna
    color: '#ff6c92'
    avatar: person.anna
    calendars:
      - entity: calendar.anna
        name: Anna
    todo_lists:
      - todo.anna
  - id: ben
    color: '#03a9f4'
    avatar: person.ben
    calendars:
      - entity: calendar.ben
        name: Ben
    todo_lists:
      - todo.ben
  - id: leo
    color: '#66bb6a'
    avatar: person.leo
    calendars:
      - entity: calendar.leo
        name: Leo
  - id: family
    color: '#ffb74d'
    calendars:
      - entity: calendar.family
        show_avatar: false
        name: Family
  - id: trash_pickup
    color: '#b388ff'
    calendars:
      - entity: calendar.trash_pickup
        show_avatar: false
        name: Trash pickup
  - id: household
    lane: false
    avatar: mdi:home
    todo_lists:
      - entity: todo.household
        name: Household
        label: mdi:home
        show_avatar: false
  - id: shopping
    lane: false
    avatar: mdi:cart
    todo_lists:
      - entity: todo.shopping
        name: Shopping
        label: mdi:cart
        show_avatar: false
        show_in_calendar: false
```

::: tip Leave Edit Mode to Try It
While the dashboard is being edited, and in the editor's preview, the card opens nothing full size. Select **Done** first.
:::

::: tip Build It in the Editor
[Quick Setup](/features/editor#quick-setup) in the visual editor builds this card on your own calendars: its toolbar, what it opens full size and its colors, in order. The names and faces above are this family's: give each profile its own with **Name** and **Avatar** on its page. Quick Setup adds no to-do lists: add yours to a profile with **Add a calendar or list** on its page.
:::

## 🧭 What It Adds

| Editor                                      | YAML                                                                                 | What it adds                                                                                                            |
| ------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Layouts · List › Which Events › Date Range  | `days_to_show: 3`                                                                    | Today and the next two days                                                                                             |
| Card & Header › Toolbar                     | `legend`, `add_event`, `refresh` and `search` off, `overlay: true`                   | The layout switcher, Open Full Size and the arrows, and nothing else, so a narrow column has room for them              |
| Taps & Refresh                              | `tap_action: overlay`                                                                | A tap anywhere but on an event opens the card full size too; a tap on an event opens it in the popover, as by default   |
| Full Size › Full-Size Settings              | `overlay → view: month`, `overlay → toolbar`: `legend: chips`, `add_event`, `search` | Full size opens in Month, with a chip per profile, the add button and search                                            |
| Which Events · Calendars                    | `filter_duplicates`, `duplicate_accent_color`, avatars and colors                    | A face and a color per person; a plan on several calendars once, in gold                                                |
| To-do Lists                                 | a profile's `todo_lists`, `show_in_calendar: false` on Shopping                      | Anna's and Ben's to-dos on their days with their faces, the household's beside them, and the shopping list off the days |
| To-dos                                      | `todos → show_completed: false`                                                      | A to-do checked off leaves its day after its 3 seconds to take it back, so the column keeps only what is left           |
| Size & Spacing                              | `event_gap: 4px`, `month → event_gap: 4px`                                           | A box per event in List, and in Month's lists, which would otherwise start from Month's own 6px                         |
| Layouts · Month › Which Events › Date Range | `month → start: week`, `month → weeks: 4`                                            | Month shows the four weeks from this one, in the column and full size, so no row goes to weeks already over             |

Full size is the same card, over the dashboard: the same calendars, colors and faces, on the coming weeks, with every layout on its switcher. Close it with the red Close button, Back, Escape or a tap outside it, and the card in the column is as it was. See [Opening the Card Full Size](/features/actions#opening-the-card-full-size).

- **In the column**, the switcher redraws the same days as Columns or Grid, each as a list where the column has no room for its fewest days, and as Month. See [Switching Between Layouts](/features/header-toolbar#switching-between-layouts).
- **Month in a column** draws its narrow form: a capsule under each day's number, a segment per event in its calendar's color, and the chosen day's events listed under the weeks. `start: week` and `weeks: 4` in the `month:` block show the four weeks from this one, so today is in the top row and the chosen day's list starts two rows higher than under a whole month. A tap on a day chooses it and opens nothing. See [The Narrow Month](/features/month-view#the-narrow-month) and [The Coming Weeks](/features/month-view#the-coming-weeks).
- **Full size on a wall or a laptop**, Month draws each event's title in its day, and a day with more than its week holds ends in "+N more", which opens the whole day. Four weeks leave each week taller than six would, so fewer days need it. See [The Day Panel](/features/month-view#the-day-panel).
- **Full size on a phone** covers the screen, and Month draws its narrow form again, listing every event of the chosen day. In Grid it draws as many of seven days as fit. See [Opening the Card Full Size](/features/actions#opening-the-card-full-size).
- **The to-dos in the column** stand on their days among the events, each with its circle to check it off, and today counts the overdue ones, such as **⊙ 2**. **To-dos** at the end of the switcher gives the column the lists, opening on every list's next to-dos; a list's page starts with an **Add to-do** line. In a column this narrow, the switcher shows its layouts as icons. See [On Calendar Days](/features/todos#on-calendar-days) and [The To-dos View](/features/todos#the-to-dos-view).
- **Full size with the lists** docks the [sidebar](/features/todos#the-sidebar) beside Month on a wall or a laptop about 1,000px wide or wider, with **Today** and every list at a glance, the shopping list among them; on a phone, full size has no room for it, and the lists are a press on **To-dos** away. See [Opening the Card Full Size](/features/todos#opening-the-card-full-size).
- **Adding** happens full size: the add button opens a form for an event or a to-do, and a tap on a free day does too; a tap on a free hour or a drag down Grid's hours adds an event. A to-do also goes on from **Add to-do** on a list's page in To-dos, in the column too. See [Tapping a Day to Add an Event](/features/actions#tapping-a-day-to-add-an-event) and [Adding Events & To-dos](/features/todos#adding-events-to-dos).

## 🔀 Adapt It

- **Only the arrows.** `view_switcher: false` under `toolbar` keeps the card a list in its column, with a small switcher of its own for List and To-dos; add `view_in: full_size` under `todos:` to leave that out too. Full size still offers every layout and To-dos.
- **The button alone, or the tap alone.** Delete `tap_action`, and only Open Full Size opens it; delete `overlay: true` from `toolbar`, and only a tap does.
- **Every tap opens it.** `event_tap_action: none` makes a tap on an event open the card full size as well. Full size still opens an event on a tap.
- **The week in Grid.** Delete `view: month` under `overlay:`, and full size opens in Grid on seven days.
- **The lists full size only.** Add `show_in_calendar: false` to every list and `view_in: full_size` under `todos:`, and the narrow column draws no to-dos and no To-dos in its switcher, only today's overdue count; full size keeps the lists. See [The To-dos View Full Size Only](/features/todos#the-to-dos-view-full-size-only).
- **The calendar month.** Delete `start` and `weeks` from the `month:` block, and Month shows the month's six weeks, in the column and full size, with the days of the months beside it faded. See [The Coming Weeks](/features/month-view#the-coming-weeks).

## 📚 Next Steps

- [Opening the Card Full Size](/features/actions#opening-the-card-full-size) — what full size opens with, and what it leaves behind
- [The Narrow Month](/features/month-view#the-narrow-month) and [The Day List](/features/month-view#the-day-list) — Month in a narrow column and on a phone
- [Switching Between Layouts](/features/header-toolbar#switching-between-layouts) — the switcher, and how it folds
- [Family Hub](/guide/family-calendar) — the same family on a wall tablet, with every control on the card
- [Configuration Reference](/reference/configuration) — every option
