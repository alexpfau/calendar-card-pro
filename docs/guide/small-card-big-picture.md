# Small Card, Big Picture

Anna, Ben and their baby son Leo, the invented family of [the Family Hub](/guide/family-calendar), keep their calendar in a narrow column of the dashboard they already have, beside the lights and the heating. It shows the next three days with the family's to-dos on them, switches to any layout or to the lists where it sits, and one tap opens the same card full size, on the four weeks from this one with the to-do sidebar beside them.

## 🖼️ See It

The card in use on a tablet's dashboard, then three stills: the card in its column, full size on a tablet, and full size on a phone.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/journey_small_card.mp4" poster="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/journey_small_card_poster.jpg" width="800" height="500" loop muted playsinline controls preload="metadata" aria-label="A tablet dashboard with the small card in a narrow column, listing the next three days: a finger switches it to Month, the four weeks from this one, where each day has a colored capsule under its number and Monday's events are listed under the weeks, and taps Family lunch, whose popover shows its time, that it repeats every 4 weeks and Anna's, Ben's and Leo's calendars; then it presses Open Full Size, and the card opens over the dashboard on the same four weeks, with a chip for each profile; it taps +2 more on Saturday, October 31, and the whole day opens in a panel; it taps Call Clara there, one of the two the day had no room for, whose popover opens above the panel, and Escape returns to the day; it taps Thursday's zoo trip, whose popover shows London on a small map; it switches to Grid, the week on the hours; and it closes full size and switches the small card back to List"></video><br>

Switch to Month and tap an event, open the coming weeks full size, open a busy Saturday and an event it had no room for, see the zoo trip on a map, switch to Grid, and close it again.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_small_card.png" alt="The same narrow card twice in a dashboard column: as a list of the next three days with the family's faces and colors and ringed to-dos among the events, under a lean toolbar of a layout switcher with a To-do view, an Open Full Size button and arrows, and switched to Month on the four weeks from this one, where each day has a colored capsule under its number and Monday's events and its to-do are listed under the weeks" width="800"><br>

In a dashboard column: the next three days as a list, and the same card switched to Month, with the chosen day's events under the weeks.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_small_card_full_size.png" alt="A wall tablet with the card opened full size over the dimmed dashboard in Month on the four weeks from this one, a to-do panel on its left, to-dos and an overdue badge in the day cells, and the zoo trip on Thursday open in its popover with its time, its repeat, London on a small map and the calendars of Ben and Leo" width="800"><br>

A tap opens it full size, on the four weeks from this one, with a chip per profile, add and search. A tap on the zoo trip opens it, with London on a map.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_small_card_phone.png" alt="A phone with the card opened full size over the whole screen in Month: the four weeks from this one with a capsule under each day, and Monday's events and its to-do listed under them with an overdue badge, under an icon switcher with Month selected" width="390"><br>

On a phone, full size covers the screen, and Month lists the chosen day's events under its weeks.

## 📋 Copy the Card

Replace the `calendar.*` ids with your own calendars, each `person.*` with someone from **Settings → People**, and each `todo.*` with a to-do list of your own.

```yaml
type: custom:calendar-card-pro
config_version: 8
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
agenda:
  list:
    columns: auto
month:
  mode: weeks
todos:
  show_completed: false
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
    calendars:
      - entity: calendar.family
        show_avatar: false
        name: Family
  - id: household
    lane: false
    avatar: mdi:home
    todo_lists:
      - entity: todo.household
        name: Household
        label: mdi:home
        show_avatar: false
```

::: tip Leave Edit Mode to Try It
While the dashboard is being edited, and in the editor's preview, the card opens nothing full size. Select **Done** first.
:::

::: tip Build It in the Editor
[Quick Setup](/features/editor#quick-setup) in the visual editor builds this card on your own calendars: its toolbar, what it opens full size and its colors, in order. The people above are this family's: link each profile to someone of your own with **Home Assistant Person** on its page, or give it a **Name** and **Avatar**. Quick Setup adds no to-do lists: add yours to a profile with **Add a calendar or list** on its page.
:::

## 🧭 What It Adds

| Editor                            | YAML                                                                                 | What it adds                                                                                         |
| --------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Agenda › How It Opens             | `days_to_show: 3`                                                                    | Today and the next two days                                                                          |
| Agenda › Size & Spacing, for List | `agenda → list → columns: auto`                                                      | Nothing in a narrow column; on a wide card the days run on side by side, scrolling on past the three |
| Card & Header › Toolbar           | `legend`, `add_event`, `refresh` and `search` off, `overlay: true`                   | The layout switcher, the button for full size and the arrows, so a narrow column has room for them   |
| Taps & Refresh                    | `tap_action → action: overlay`                                                       | A press anywhere but on an event opens the card full size too                                        |
| Full-Size Settings                | `overlay → view: month`, `overlay → toolbar`: `legend: chips`, `add_event`, `search` | Full size opens in Month, with a button for each profile, adding and search                          |
| Profiles · Which Events           | each profile's `person` and `color`, `filter_duplicates`, `duplicate_accent_color`   | A face and a color per [profile](/features/people); a plan in several calendars once, in gold        |
| To-do                             | `todos → show_completed: false`                                                      | A to-do checked off leaves the column                                                                |
| Layout Defaults › Size & Spacing  | `event_gap: 4px`                                                                     | A box for each event                                                                                 |
| Month › How It Opens              | `month → mode: weeks`                                                                | [The coming weeks](/features/month-view#weeks), in the column and at full size                       |

[Full size](/features/actions#opening-the-card-full-size) is the same card over the dashboard. Close it, and the card in the column is as it was.

- **In the column**, Month is [the small one](/features/month-view#the-narrow-month), with the chosen day's events under it, and Grid turns into a List where not even one day fits.
- **On a wall or a laptop**, full size shows each event's title in its day, with the [to-do sidebar](/features/todos#the-sidebar) beside it.
- **On a phone** it covers the screen.
- **Adding** happens at full size, with **+** or a press on an hour in Grid. A to-do goes on from the column too, under **To-do**.

## 🔀 Adapt It

- **Only the arrows.** `view_switcher: false` under `toolbar` keeps the card a list in its column. A small switch between Agenda and To-do stays; `views: [agenda, time_grid, month, year]`, which leaves out `todos`, takes that away too.
- **The button alone, or the press alone.** Delete `tap_action`, and only the button opens it; delete `overlay: true` from `toolbar`, and only a press does.
- **Every press opens it.** `event_tap_action → action: none` makes a press on an event open the card full size as well. There, events still open.
- **The week in Grid.** Delete `view: month` under `overlay:`, and full size opens in Grid on seven days.
- **The lists at full size only.** Add `show_in_calendar: false` to every list and `views: [agenda, time_grid, month, year]`. See [The To-do View Full Size Only](/features/todos#the-to-do-view-full-size-only).
- **The calendar month.** Delete the `month:` block, and Month shows this month's six weeks.

## 📚 Next Steps

- [Opening the Card Full Size](/features/actions#opening-the-card-full-size) — what full size opens with, and what it leaves behind
- [Month](/features/month-view) — in a narrow column and on a phone
- [Family Hub](/guide/family-calendar) — the same family on a wall tablet, with every control on the card
- [Configuration Reference](/reference/configuration) — every option
