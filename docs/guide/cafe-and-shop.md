# Café & Shop

A small café with a shop counter keeps one card on a tablet in the back and the same card on the
staff's phones. It answers the question each of Maya, Ben and Leo asks at the start of a shift:
what is mine today? The shifts and bookings share one calendar, the café and the shop have a
to-do list each, and any job on either list can be handed to someone.

## 🖼️ See It

<!-- Still needed: .github/img/story_cafe_shop.png, the back-room tablet (about 1280 px) in
Columns with a lane each for Shifts & Bookings, Café and Shop across Monday to Friday, the to-do
sidebar docked on Today, and the toolbar's Only before the chips Maya, Ben, Leo, Shifts &
Bookings, Café and Shop. On Wednesday: "Prepare party" in the Café lane with Maya's face after
the title, "Order oat milk" with Ben's, "Restock postcards" in the Shop lane with Maya's, and
"Wipe the display case" in the Shop lane with no face. -->

The back-room tablet on the week: a lane each for the shifts and bookings, the café's jobs and
the shop's, and beside it the sidebar with today's jobs. A job handed to someone shows their face
after its title; a job nobody has taken shows none.

<!-- Still needed: .github/img/story_cafe_shop_only.png, the same tablet after Only → Maya:
the control reads Show all, every chip but Maya's is gray, the lanes hold only "Prepare party"
and "Restock postcards", and the sidebar's Today only Maya's jobs. -->

**Only Maya**, chosen from **Only**: her jobs on both lists, and nothing else, until **Show
all**.

<!-- Still needed: .github/img/story_cafe_shop_phone.png, two phones (about 390 px) side by side:
the card in List with the chips folded into the filter button and its menu open, each row ending
in Only; and the same card after Only on Maya, with the "Only Maya ×" line under the heading. -->

A phone on shift: the chips fold into the filter menu, whose rows each end in **Only**, and
**Only Maya ×** under the heading says what is shown.

<!-- Still needed: .github/img/story_cafe_shop_details.png, the details of "Prepare party" open on
the tablet: Assigned to with Nobody, Maya (picture), Ben (coffee icon) and Leo (initial), Maya
checked, and Priority set to High. -->

A job's details hand it to someone: **Assigned to** lists the whole staff, and **Priority** marks
what cannot wait.

## 📋 Copy the Card

Replace `calendar.shifts_bookings` with your shared calendar, `person.maya` with someone from
**Settings → People**, and each `todo.*` with a to-do list of your own. Both lists need to keep
notes, as Local To-do, Google Tasks and Todoist do, because that is where the card writes who a job
is for; see [What Each List Can Do](/features/todos#what-each-list-can-do).

```yaml
type: custom:calendar-card-pro
title: Café & Shop
view: column
days_to_show: 5
toolbar:
  show: true
  legend: chips
  reset: true
column:
  lanes: true
list:
  days_to_show: 3
config_version: 7
profiles:
  - id: maya
    name: Maya
    person: person.maya
    color: '#e91e63'
  - id: ben
    name: Ben
    color: '#3f51b5'
    avatar: mdi:coffee
  - id: leo
    name: Leo
    color: '#00897b'
  - id: shifts_bookings
    color: '#ffb300'
    calendars:
      - entity: calendar.shifts_bookings
        show_avatar: false
        name: Shifts & Bookings
  - id: cafe
    name: Café
    color: '#8d6e63'
    avatar: mdi:coffee-maker
    todo_lists:
      - entity: todo.cafe
        label: mdi:coffee-maker
        show_avatar: false
  - id: shop
    name: Shop
    color: '#607d8b'
    avatar: mdi:storefront
    todo_lists:
      - entity: todo.shop
        label: mdi:storefront
        show_avatar: false
```

::: tip Build It in the Editor
In the visual editor, **+ Add** makes each of them in one pass. Choose **Person** for Maya, Ben
and Leo, give each a name, Maya her Home Assistant person and Ben a coffee icon under **Icon &
Color**, and pick no calendar or list. Choose **Shared Space** for the Café and the Shop, name
each, and pick its list under **Calendars & Lists**. Add the shifts calendar on its own. See
[Adding a Person or a Shared Space](/features/people#adding-a-person-or-a-shared-space).
:::

## 🧭 What It Adds

| Editor                            | YAML                                   | What it adds                                                                    |
| --------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------- |
| People & Shared Spaces › a person | `profiles`, `name`, `person`           | Maya, Ben and Leo, who hold no calendar or list but can be handed jobs          |
| People & Shared Spaces › a space  | `profiles`, `color`, `avatar`          | The café and the shop, each with its own color, icon, lane and chip             |
| To-do Lists › each list           | a profile's `todo_lists`               | Each business's list under its space, so its jobs can go to anyone on the staff |
| To-dos                            | nothing: it comes on with assigning    | Low, medium or high on any job, shown as one to three marks before its title    |
| A layout's page › Calendar Lanes  | `column: lanes: true`                  | A lane each for the shifts, the café and the shop across the week               |
| Card & Header › Toolbar           | `show: true`, `legend: chips`, `reset` | The chips, **Only** before them, and Reset for whoever picks up the tablet next |

- **People with nothing under them.** Maya's chip shows her picture from Home Assistant, Ben's his
  coffee icon and Leo's his initial in his color. Their chips sit ahead of the others, and they
  are there because the café's and the shop's lists take assignees; see
  [Assigning To-dos](/features/people#assigning-to-dos).
- **Assigning is on by itself.** A card with a person and a shared list that keeps notes assigns
  without a setting. In a job's details, **Assigned to** offers Nobody and the whole staff, more
  than one of them if a job takes two; **Save** writes it. See
  [Assignees & Priority](/features/todos#assignees-priority).
- **Who does it, and where it lives.** A job keeps its list's color and lane, and shows its
  people's faces after the title in the lanes and at the end of its row in the sidebar's Today.
  In a layout without lanes, such as a phone's List, the faces take the place of the list's icon.
- **Filtering by person and by business read differently.** Ben's chip off hides the jobs that
  are his alone, and keeps one he shares with Maya. The Café's chip off hides the whole café
  list, whoever has its jobs.
- **Only.** **Only** before the chips shows one of them, Maya say, and nothing else: her jobs on
  both lists, none of the shifts and none of the jobs nobody has taken. The next person picks
  themselves from the same list, and **Not assigned** at its end shows what is still free. **Show
  all**, any chip or Reset brings everyone back, and the chips are as they were. See
  [Showing One Person](/features/people#showing-one-person).
- **On a phone**, `list: days_to_show: 3` and the switcher give List three days, the chips fold
  into the filter menu, and each of its rows ends in **Only**.

::: tip Where the Names Are Kept
Who a job is for is written as a line at the end of its notes, such as
`CCP-META/1: assignee=person.maya; priority=high`. The card hides that line; other apps that show
the list's notes show it as text, and leaving it there keeps the job assigned. Who can see the
card or a calendar is not changed by any of this; that is each calendar's own
[Who Sees It](/features/core-settings#showing-a-calendar-under-conditions).
:::

## 🔀 Adapt It

- **A list each instead.** Each person can have a list of their own, with their face and color,
  and no assigning at all:

  ```yaml
  todo_lists:
    - entity: todo.maya
      label: person.maya
      color: '#e91e63'
    - entity: todo.ben
      label: mdi:coffee
      color: '#3f51b5'
  ```

  Handing a job over is then a move to another list, unassigned work needs a list of its own, and
  two businesses need a list per person each. Shared lists keep that to one list per business.

- **Link the staff to Home Assistant people.** `person:` on Leo as well gives him his picture, and
  on any of them makes a job assigned on this card read the same on every other card in the
  building that lists them. Ben keeps his coffee icon while his `label` is written; remove it for
  his picture.
- **Lock the tablet.** `allow_delete: false` under `todos:` keeps jobs from being deleted by
  accident, while checking off, adding and assigning still work. `allow_edit: false` also stops
  renaming, and assigning with it, since who does a job is part of its details. See
  [Locking a Wall Tablet](/features/todos#locking-a-wall-tablet).
- **No priority.** `todos: priority: false` turns it off, and only who does what is kept.

## 📚 Next Steps

- [People & Shared Spaces](/features/people) — people, shared spaces, and what they give their
  calendars and lists
- [Assignees & Priority](/features/todos#assignees-priority) — how assignments are stored and read
- [Showing One Person With Only](/features/header-toolbar#showing-one-person-with-only) — every rule
  of Only
- [Chores & Shopping](/guide/chores-and-shopping) — a card of to-do lists alone, for a home
- [Configuration Reference](/reference/configuration#people-shared-spaces) — every option
