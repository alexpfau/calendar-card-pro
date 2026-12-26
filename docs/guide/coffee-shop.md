# Coffee Shop

A small coffee shop keeps one card on a tablet in the back room and the same card on the staff's
phones. It answers the question each of Sami, Kofi and Elif asks at the start of a shift: what is
mine today? The shift schedule and the bookings are two calendars, the shop's jobs are one to-do list, and any
job on it can be assigned to one person or to two.

## 🖼️ See It

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_coffee_shop.png" alt="A coffee shop's back-room tablet in Columns from Wednesday to Sunday: a lane each for Sami, Kofi and Elif headed by their initials on discs in their colors, with their shifts, and a lane for the café headed by a coffee cup, with Wednesday's jobs, the birthday party for 14 guests, and the week's deliveries and toddler group; chips for Sami, Kofi, Elif and Café beside the month, and the to-do sidebar on Today, where the oat milk order shows S, the party's set-up K and E, and the espresso machine's backflush, coming up, K"><br>

The back-room tablet on the week: a lane each for Sami, Kofi and Elif with their shifts, a lane
for the shop with its bookings and deliveries, and the sidebar with today's jobs. A job assigned to
someone shows their face; the party's set-up shows two.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_assign_only.mp4#t=0.001" width="740" height="463" loop muted playsinline controls preload="auto" aria-label="The coffee shop's back-room tablet on the week: a tap on Set up the birthday party in the sidebar opens its details, Kofi and Elif are checked under Assigned to, and Save puts K and E on the job in the sidebar and in the café's lane; then Only on Elif's row of the filter's menu leaves her shifts and the one job she shares, with Reset beside refresh"></video><br>

A job is assigned in its details: **Assigned to** checks Kofi and Elif, **Save** puts both faces on
it, and **Only** on Elif's row shows what is hers.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_coffee_shop_only.png" alt="The same tablet under Only Elif: every chip but hers gray and Reset beside the toolbar's buttons, her lane with her late shift on Wednesday, her early shift on Friday and her late shift on Saturday, the café's lane with only Set up the birthday party, marked K and E, and the sidebar's Today with that one job"><br>

**Only Elif**, chosen on Elif's row of the filter's menu: her shifts and her one job, which she
shares with Kofi, and nothing else, until **Only** is pressed again.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_coffee_shop_phone.png" alt="Two phones in List: on the first the filter's menu is open over the days, Sami, Kofi, Elif and Café each checked with Only at its end and Not assigned below them; on the second, after Only on Kofi, the line Only Kofi with a cross under the heading, his shifts on Wednesday, Thursday and Friday each led by K, the birthday party's set-up led by K and E, and the espresso machine's backflush led by K" width="600"><br>

A phone on shift: the chips fold into the filter menu, whose rows each end in **Only**, and
**Only Kofi ×** under the heading says what is shown.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_coffee_shop_details.png" alt="The details of Set up the birthday party: the notes Push two tables together, 14 chairs, a jug of water per table, due today at 14:30, on the Café list, Priority High, and Assigned to showing K and E" width="340"><br>

A job's details: **Priority** flags what cannot wait, and **Assigned to** shows who has it.

## 📋 Copy the Card

Replace `calendar.cafe_shifts` with your shift schedule, `calendar.cafe_bookings` with the calendar your
bookings and deliveries go on, `todo.cafe_jobs` with a to-do list of your own, and the names with your
team's. The list needs to keep notes, as Local To-do, Google Tasks and Todoist do, because that is
where the card writes who a job is for; see
[What Each List Can Do](/features/todos#what-each-list-can-do).

```yaml
type: custom:calendar-card-pro
config_version: 8
days_to_show: 5
toolbar:
  show: true
  legend: chips
  reset: true
agenda:
  mode: day_cards
  list:
    days_to_show: 3
  day_cards:
    lanes: true
todos:
  sidebar_mode: today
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
[Quick Setup](/features/editor#quick-setup) in the visual editor builds this card on your own calendars, as
**Team & To-dos**: add each person with the shift schedule, and the shop as the shared space with its bookings
and jobs. It filters the schedule by each name by itself. To build it by hand, **Add** under **Profiles** makes each profile in one pass: its name, its
avatar and what it holds. Add Sami, Kofi and Elif each with the shift schedule, then on each one's
schedule entry set **Only Show Events Containing** to their name. Add the Café with the bookings calendar
and the jobs list. See [Adding a Profile](/features/people#adding-a-profile).
:::

## 🧭 What It Adds

| Editor                               | YAML                                   | What it adds                                                                |
| ------------------------------------ | -------------------------------------- | --------------------------------------------------------------------------- |
| Profiles › Sami, Kofi and Elif       | `profiles` with `name`, `color`        | The staff, each with a button in the filter, a lane and their initials      |
| Profiles › each one's shifts         | a calendar's `allowlist`               | One schedule, each shift under the person it names                          |
| Profiles › the Café                  | a profile's `calendars`, `todo_lists`  | The bookings and the jobs under one color and a coffee cup                  |
| Agenda › How It Opens, for Day Cards | `agenda → day_cards → lanes: true`     | A lane each across the week                                                 |
| To-do › Sidebar                      | `todos: sidebar_mode: today`           | The sidebar opens on what is overdue, due today and coming up               |
| Card & Header › Toolbar              | `show: true`, `legend: chips`, `reset` | A button for each profile, the filter's menu with **Only** in it, and Reset |

- **One schedule, a shift under each person.** Each shift's title has to name the person. See [One Calendar in Two Profiles](/features/people#one-calendar-in-two-profiles).
- **Giving out a job.** In a job's details, **Assigned to** offers everybody, and needs no option. Check two, and both faces are on it. It is still one job: whoever checks it off checks it off for both. See [Assignees & Priority](/features/todos#assignees-priority).
- **What is mine today?** [**Only**](/features/header-toolbar#showing-one-profile-with-only) on Kofi's row shows his shifts and his jobs. **Not assigned** shows what is still free.
- **On a phone**, the [mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn) switches to a List of three days.

::: tip Where the Names Are Kept
Who has a job is a line at the end of its notes, such as `CCP-META/1: assignee=kofi,elif`. The card hides it. If somebody deletes it in another app, nobody has the job.
:::

## 🔀 Adapt It

- **One name inside another**, as Sami in Samira: `filter_match: whole_words` on each schedule matches the whole name. See [Matching Whole Words](/features/filtering#matching-whole-words).
- **Pictures.** `person: person.kofi` on Kofi's profile gives him his picture from Home Assistant.
- **A shared schedule instead.** A profile of its own for all shifts is shorter to write, but then **Only** hides every shift, one's own too:

  ```yaml
  profiles:
    - id: shifts
      name: Shifts
      calendars:
        - calendar.cafe_shifts
  ```

- **A phone that starts as a List.** Add [`narrow`](/features/header-toolbar#starting-another-way-on-a-narrow-card):

  ```yaml
  narrow:
    view: agenda
    mode: list
  ```

- **Back by itself.** The tablet can go back to everybody after some minutes without a touch. See [Returning to the Start by Itself](/features/header-toolbar#returning-to-the-start-by-itself).
- **Lock the tablet.** `allow_delete: false` under `todos:` keeps jobs from being deleted. `allow_edit: false` stops changing them, and with it giving them out.
- **No priority.** `priority: false` under `todos:` leaves it out.

## 📚 Next Steps

- [Profiles](/features/people) — profiles, their avatars, and what they give their calendars and lists
- [Assignees & Priority](/features/todos#assignees-priority) — who does what
- [Chores & Shopping](/guide/chores-and-shopping) — a card of to-do lists alone, for a home
- [Configuration Reference](/reference/configuration#profiles) — every option
