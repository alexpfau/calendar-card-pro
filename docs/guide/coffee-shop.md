# Coffee Shop

A small coffee shop keeps one card on a tablet in the back room and the same card on the staff's
phones. It answers the question each of Sami, Kofi and Elif asks at the start of a shift: what is
mine today? The shift schedule and the bookings are two calendars, the shop's jobs are one to-do list, and any
job on it can be handed to one person or to two.

## 🖼️ See It

<!-- Still needed: .github/img/story_coffee_shop.png, the back-room tablet (about 1280 px) in
Columns from Wednesday to Sunday, with a lane each for Sami, Kofi, Elif and the Café, each headed
by its avatar: S, K and E on discs tinted in their colors and the Café's coffee cup. Each person's
shifts stand in their lane; the Café lane holds Wednesday's "Birthday party, 14 guests" at 15:00
and the week's deliveries and toddler group. The toolbar's chips Sami, Kofi, Elif and Café, each
led by its avatar, with the filter button beside them. The to-do sidebar docked on
Today: "!!! Set up the birthday party" with K and E overlapping at the row's end, "Order oat milk"
with S, "Write the specials board" with no face, and "Backflush the espresso machine" coming up. -->

The back-room tablet on the week: a lane each for Sami, Kofi and Elif with their shifts, a lane
for the shop with its bookings and deliveries, and the sidebar with today's jobs. A job handed to
someone shows their face; the party's set-up shows two.

<!-- Clip needed: .github/img/clip_assign_only.mp4, 6 to 9 seconds on the same tablet, opening
on the week with "Set up the birthday party" given to nobody yet: a tap opens its details, Kofi
and Elif are checked under Assigned to, Save closes the details, and the shot holds about a second
from the moment K and E appear on the job in the sidebar and the Café lane; then Only on Elif's row
of the filter's menu, the menu closed again, leaves her shifts and the one job she shares, with
Reset now beside the chips. -->

A job's details hand it out: **Assigned to** checks Kofi and Elif, **Save** puts both faces on
it, and **Only** on Elif's row shows what is hers.

<!-- Still needed: .github/img/story_coffee_shop_only.png, the same tablet after Only on Elif's row
of the filter's menu, closed again: every chip but Elif's is gray, Reset shows beside them, her lane holds her shifts on Wednesday,
Friday and Saturday, the Café lane only "Set up the birthday party" on Wednesday with K and E on
it, and the sidebar's Today that one job. -->

**Only Elif**, chosen on Elif's row of the filter's menu: her shifts and her one job, which she
shares with Kofi, and nothing else, until **Only** is pressed again.

<!-- Still needed: .github/img/story_coffee_shop_phone.png, two phones (about 390 px) side by
side in List, Wednesday to Friday: the chips folded into the filter button with its menu open,
rows Sami, Kofi, Elif and Café each ending in Only, and Not assigned at its end; and the same card
after Only on Kofi, its menu closed, with the "Only Kofi ×" line under the heading, his Wednesday and Thursday
shifts and Friday's late shift each led by K, "!!! Set up the birthday party" led by K and E, and
"!! Backflush the espresso machine" led by K. -->

A phone on shift: the chips fold into the filter menu, whose rows each end in **Only**, and
**Only Kofi ×** under the heading says what is shown.

<!-- Still needed: .github/img/story_coffee_shop_details.png, the details of "Set up the birthday
party" open on the tablet with the Assigned to menu closed: Priority High, then Assigned to showing
K and E, due Wednesday at 14:30, and the notes "Push two tables together, 14 chairs, a jug of water
per table." -->

A job's details: **Priority** flags what cannot wait, and **Assigned to** shows who has it.

## 📋 Copy the Card

Replace `calendar.cafe_shifts` with your shift schedule, `calendar.cafe_bookings` with the calendar your
bookings and deliveries go on, `todo.cafe_jobs` with a to-do list of your own, and the names with your
team's. The list needs to keep notes, as Local To-do, Google Tasks and Todoist do, because that is
where the card writes who a job is for; see
[What Each List Can Do](/features/todos#what-each-list-can-do).

```yaml
type: custom:calendar-card-pro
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
todos:
  sidebar_mode: today
config_version: 7
profiles:
  - id: sami
    name: Sami
    color: '#3949ab'
    calendars:
      - entity: calendar.cafe_shifts
        allowlist: Sami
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
```

Every one of them is a profile. Sami, Kofi and Elif each hold the shift schedule, filtered to the shifts
that name them, such as _Late shift: Elif_, and take their initials as their avatar on a disc in
their color. The Café holds the bookings and the jobs, with a coffee cup for an avatar.

::: tip Build It in the Editor
In the visual editor, **Add** under **Profiles** makes each profile in one pass: its name, its
avatar and what it holds. Add Sami, Kofi and Elif each with the shift schedule, then on each one's
schedule entry set **Only Show Events Containing** to their name. Add the Café with the bookings calendar
and the jobs list. See [Adding a Profile](/features/people#adding-a-profile).
:::

## 🧭 What It Adds

| Editor                           | YAML                                   | What it adds                                                          |
| -------------------------------- | -------------------------------------- | --------------------------------------------------------------------- |
| Profiles › Sami, Kofi and Elif   | `profiles` with `name`, `color`        | The staff, each with a chip, a lane and their initials                |
| Profiles › each one's shifts     | a calendar's `allowlist`               | One schedule, each shift under the person it names                    |
| Profiles › the Café              | a profile's `calendars`, `todo_lists`  | The bookings and the jobs under one chip, color and coffee-cup avatar |
| To-dos                           | nothing: it comes on with assigning    | Low, medium or high on any job, shown as one to three `!` before it   |
| A layout's page › Calendar Lanes | `column: lanes: true`                  | A lane each for Sami, Kofi, Elif and the Café across the week         |
| To-dos › Sidebar                 | `todos: sidebar_mode: today`           | The sidebar opens on Today: what is overdue, due today and coming up  |
| Card & Header › Toolbar          | `show: true`, `legend: chips`, `reset` | The chips, the filter button with **Only** in its menu, and Reset     |

- **One schedule, a shift under each person.** The shifts are one calendar, as a shared schedule is, and each
  person's profile holds it with `allowlist` set to their name, so Kofi's shifts stand in his lane,
  carry his color and hide with his chip. Each shift's title has to name the person; see
  [One Calendar in Two Profiles](/features/people#one-calendar-in-two-profiles) and
  [Filtering by Event Name](/features/filtering#filtering-by-event-name).
- **Initials for faces.** A profile with no picture shows the initials of its name, one letter for
  a one-word name, on a disc tinted in its color. Three people with three colors and three letters
  tell apart at a glance, and the Café's coffee cup on a solid disc is plainly not a person. See
  [Name, Color & Avatar](/features/people#name-color-avatar).
- **Assigning is on by itself.** A card with two or more profiles and a list that keeps notes
  assigns without a setting. In a job's details, **Assigned to** offers None, Sami, Kofi, Elif and
  the Café, each led by its avatar. A press hands the job to that profile, or takes it back.
  **Save** writes it. See [Assignees & Priority](/features/todos#assignees-priority).
- **A job two people share.** Check both in **Assigned to**, and both faces show on the job, as
  Kofi and Elif set up the party together. It is one job: either of them checking it off checks it
  off for both, so give each their own job where each has to do it.
- **Who does it, and where it lives.** A job keeps its list's color and stands in the Café lane,
  with its people's faces after the title there and at the end of its row in the sidebar's Today.
  In a layout without lanes, such as a phone's List, the faces lead the row.
- **Filtering by person and by shop read differently.** Kofi's chip off hides his shifts and the
  jobs that are his alone, and keeps the party's set-up, which Elif shares. The Café's chip off
  hides the bookings and the whole list, whoever has its jobs.
- **Only.** **Only** on a row of the filter's menu shows that profile alone, Kofi say: his shifts
  and his jobs, and none of the bookings or the jobs nobody has taken. The next person picks
  themselves from the same menu, and **Not assigned** at its end shows what is still free, the
  specials board here. **Only** pressed again or the × on its line brings everyone back, with the
  chips as they were, and Reset starts the whole card over. See
  [Showing One Profile With Only](/features/header-toolbar#showing-one-profile-with-only).
- **On a phone**, `list: days_to_show: 3` and the switcher give List three days, the chips fold
  into the filter menu, and each of its rows ends in **Only**.

::: tip Where the Names Are Kept
Who a job is for is written as a line at the end of its notes, such as
`CCP-META/1: assignee=kofi,elif; priority=high`, naming each profile by its `id`. The card hides
that line; other apps that show the list's notes show it as text, and leaving it there keeps the
job assigned. None of this changes whose calendars and lists the card draws for each viewer;
that is each profile's own [Who Sees It](/features/people#who-sees-a-profile).
:::

## 🔀 Adapt It

- **A shared schedule instead.** A profile of its own for the shifts, with no `allowlist`, is
  shorter to write, but **Only** on a staff member's row then hides every shift, their own
  included, since the schedule is nobody's:

  ```yaml
  profiles:
    - id: shifts
      name: Shifts
      calendars:
        - calendar.cafe_shifts
  ```

- **One name inside another.** Where a name sits inside another, as Sami does in Samira,
  `filter_match: whole_words` on each schedule entry matches it as a whole word only; see
  [Matching Whole Words](/features/filtering#matching-whole-words).
- **Link the staff to Home Assistant people.** `person: person.kofi` on Kofi's profile gives him
  his picture from Home Assistant in place of his initial, where the person has one, and his name
  there too where the profile writes no `name`. A job names its people by their
  profile's `id`, so another card in the building that gives Kofi the profile `id: kofi` reads his
  jobs as his too.
- **A list each instead.** Each person can have a list of their own under their profile, with
  their face and color. Handing a job over is then a move to another list, and unassigned work needs
  a list of its own; one shared list keeps that to one list.
- **Lock the tablet.** `allow_delete: false` under `todos:` keeps jobs from being deleted by
  accident, while checking off, adding and assigning still work. `allow_edit: false` also stops
  renaming, and assigning with it, since who does a job is part of its details. See
  [Locking a Wall Tablet](/features/todos#locking-a-wall-tablet).
- **No priority.** `todos: priority: false` turns it off, and only who does what is kept.
  `todos: assignees: false` turns assigning off, and priority with it unless `priority: true` is
  written.

## 📚 Next Steps

- [Profiles](/features/people) — profiles, their avatars, and what they give their calendars and
  lists
- [Assignees & Priority](/features/todos#assignees-priority) — how assignments are stored and read
- [Showing One Profile With Only](/features/header-toolbar#showing-one-profile-with-only) — every rule
  of Only
- [Chores & Shopping](/guide/chores-and-shopping) — a card of to-do lists alone, for a home
- [Configuration Reference](/reference/configuration#profiles) — every option
