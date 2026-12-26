# Profiles

A profile is whoever or whatever calendars and to-do lists belong to: Anna, Ben, the family, the café. All that is under one
shares its name, its color, its avatar, its button in the [filter](/features/header-toolbar#showing-hiding-calendars) and its
[lane](/features/lanes).

## 🪪 Adding a Profile

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - id: anna
    name: Anna
    person: person.anna
    color: '#e91e63'
    calendars:
      - calendar.anna
      - entity: calendar.anna_work
        name: Work
        private: true
    todo_lists:
      - todo.anna
  - id: family
    name: Family
    avatar: mdi:home
    calendars:
      - calendar.family
  - calendars:
      - calendar.holidays
```

| Option                  | Type   | Default                    | Description                                                                                                                               |
| ----------------------- | ------ | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles → name`       | string | its person's or calendar's | What it is called                                                                                                                         |
| `profiles → person`     | string | -                          | A person in Home Assistant, for the name and the picture                                                                                  |
| `profiles → calendars`  | list   | -                          | Its calendars, each an entity ID or with [options of its own](/features/core-settings#available-options-for-entity-configuration-objects) |
| `profiles → todo_lists` | list   | -                          | Its [to-do lists](/features/todos#adding-to-do-lists), the same way                                                                       |
| `profiles → id`         | string | from its name              | Never shown. To-dos and devices remember the profile by it                                                                                |

- **The order** is that of the filter, the lanes and **Assigned to**. Lanes of profiles with to-do lists alone come after the
  others.
- **A calendar alone** is a profile too, as Holidays here.
- **Somebody without a calendar** can be one, to be [given to-dos](#assigning-to-dos).

In the visual editor, use **Add** under **Profiles**.

::: tip Write an id
Without one, a profile goes by its name, or its first calendar. Rename or reorder profiles in YAML, and to-dos assigned to
them can end up with somebody else. The visual editor writes every `id` when you save.
:::

::: details Which id a Profile Gets
The one you wrote, or else one made from its name, its first calendar or its first list, with `_2`, `_3` and so on after it where another
profile has it already. The ones you wrote come first. Two profiles with the same `id` can't be: the first keeps it, and the other gets a new one. If to-dos are
with the wrong person, look there first.
:::

## 🎨 Name, Color & Avatar

```yaml
profiles:
  - name: Anna
    person: person.anna # her picture
    color: '#e91e63'
  - name: Ben
    color: '#1e88e5' # his initial, in blue
  - name: Family
    avatar: mdi:home
    avatar_size: 1.5em
```

| Option                   | Type   | Default                           | Description                                                                                                                         |
| ------------------------ | ------ | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `profiles → color`       | string | Automatic                         | Color of everything under it that has none of its own. `home-assistant` takes each calendar's from Home Assistant                   |
| `profiles → avatar`      | string | the person's picture, or initials | An icon, an emoji, one or two letters, a picture's address, a `person.` entity, `home-assistant` for its calendar's icon, or `none` |
| `profiles → avatar_size` | string | `1em`                             | Its height before a title in Agenda and in Month's lists, such as `1.5em`                                                           |

**Automatic** gives each profile a color that stands apart from the others. It may change when you add or reorder profiles in
YAML, so write the ones you want to keep.

## 🏷️ Avatars Before a Title

Every event, and every to-do on a calendar day, begins with its profile's avatar, then its calendar's or list's own
[label](/features/core-settings#choosing-how-a-label-is-read). A to-do assigned to somebody has their avatar instead. For one
calendar, turn the avatar off:

```yaml
profiles:
  - name: Anna
    person: person.anna
    calendars:
      - calendar.anna
      - entity: calendar.anna_work
        show_avatar: false
        label: mdi:briefcase
```

- **With one profile alone,** initials would only repeat, so there are none unless a calendar has `show_avatar: true`. A picture or an
  avatar you chose still shows.
- **In a lane** the avatar is at the top, and not on each event, unless several share the lane.
- **An event several people have,** merged by [`filter_duplicates`](/features/filtering#filtering-duplicate-events), shows up
  to three faces and then "+2".
- **For a whole layout,** [`show_labels: false`](/features/event-content#hiding-calendar-labels) hides avatars and labels.

### Telling Profiles Apart Without Avatars

With neither avatar nor label, only the color says whose an event is. That is how a card from before v7.2 looks. For
anyone who can't tell the colors apart, turn **Show Avatar** on again or add a label. Screen readers say whose it is either
way.

## 🛤️ One Lane per Profile

Where a layout draws [lanes](/features/lanes), each profile with a calendar, or a to-do list on the days, has one of its own,
unless `lane` says otherwise: see
[Who Has a Lane](/features/lanes#who-has-a-lane).

## 👯 One Calendar in Two Profiles

A calendar can be under several profiles, each keeping some of its events. Here work goes to a profile of its own:

```yaml
profiles:
  - name: Anna
    person: person.anna
    calendars:
      - entity: calendar.anna
        blocklist: Office|WFH
  - name: Anna Work
    avatar: mdi:briefcase
    color: '#757575'
    calendars:
      - entity: calendar.anna
        allowlist: Office|WFH
```

::: warning Each Entry Has Its Own Privacy
`private: true` counts for the entry it is written on. If the calendar is private under Anna, write it under Anna Work too. The visual
editor copies it when you add the calendar to another profile. If you turn **Private** on later, do it in each.
:::

## ☑️ A Profile's Lists

See [Putting a List With a Calendar](/features/todos#putting-a-list-with-a-calendar).

## 🙋 Assigning To-dos

With two profiles or more, a to-do can be given to one or several, such as jobs in a café to whoever is on shift:

```yaml
profiles:
  - id: kofi
    name: Kofi
    color: '#00897b'
  - id: elif
    name: Elif
    color: '#c2185b'
  - name: Café
    avatar: mdi:coffee
    todo_lists:
      - todo.cafe_jobs
```

See [Assignees & Priority](/features/todos#assignees-priority), and the story [Coffee Shop](/guide/coffee-shop).

## 👁️ Who Sees a Profile

`visibility` shows a profile, with all that is under it, only where Home Assistant's conditions hold, so one card shows each
person their own, and you can hide a calendar from your partner or the children:

```yaml
profiles:
  - name: Anna
    visibility:
      - condition: user
        users:
          - 8a1c3f2e9b0d4c6a
    calendars:
      - calendar.anna
```

Write it on the profile. On a calendar inside one it does nothing. The conditions are those of a card's **Visibility** tab,
in [Showing a Calendar Under Conditions](/features/core-settings#showing-a-calendar-under-conditions). In the visual editor
it is **Who Sees It** on the profile's page, where you pick people by name; the
[user ID](/features/core-settings#private-for-everyone-but-you) is for YAML by hand.

Who doesn't see a profile can't assign a to-do to it either. One assigned to it already stays so, and reads to them as
not assigned if it is nobody else's. Only moving it to a list that keeps no notes takes the assignment off, and the card
says so before **Save**.

::: warning Tidy, Not Secret
The card still loads what it hides. To keep what a calendar says off the card, use
[`private: true`](/features/core-settings#keeping-a-calendar-private).
:::

## 🔁 Older Configurations

A card from before v7.2 has `entities` and `todo_lists` at the top. It keeps working: the card reads them as profiles, one
for each calendar, and the visual editor writes `profiles` when you save. See
[Upgrading](/guide/upgrading), also before you go back to an older version.

::: details What Changed With Profiles in v7.2

- The filter shows each profile's avatar, and labels that were a single picture, icon or emoji became avatars.
- A calendar without a color of its own got one.
- With two profiles or more, to-dos can be assigned. `todos → assignees: false` turns that off.

:::

**→ [Profiles in the configuration reference](/reference/configuration#profiles)** — every option of a profile, its
[calendars](/reference/configuration#a-profiles-calendars) and its [lists](/reference/configuration#a-profiles-lists).
