# People & Shared Spaces

A card can know the people its calendars and to-do lists belong to, and the spaces they share:
Anna, Ben and the household at home, or Maya, Ben, Leo and the café at work. Everything that
belongs to a person draws in their color and face, in one lane and behind one chip, and a shared
list can hand its to-dos to the people on the card. A card without people reads exactly as it
always has.

## 🧑‍🤝‍🧑 Adding a Person or a Shared Space

`identities` lists the card's people and shared spaces, and `belongs_to` puts a calendar or a
to-do list under one of them. Anna's personal and work calendars then read as hers at a glance,
and the family calendar and the shopping list as the household's.

```yaml
type: custom:calendar-card-pro
identities:
  - id: anna
    kind: person
    name: Anna
    person: person.anna
    color: '#e91e63'
  - id: household
    kind: shared
    name: Household
    label: mdi:home
    color: '#8d6e63'
entities:
  - entity: calendar.anna
    belongs_to: anna
  - entity: calendar.anna_work
    belongs_to: anna
  - entity: calendar.family
    belongs_to: household
  - calendar.holidays
todo_lists:
  - entity: todo.shopping
    belongs_to: household
```

| Option                | Type   | Default                    | Description                                                                               |
| --------------------- | ------ | -------------------------- | ----------------------------------------------------------------------------------------- |
| `identities`          | list   | -                          | The card's people and shared spaces                                                       |
| `identities → id`     | string | -                          | What `belongs_to` names: lower-case letters, digits and `_`, starting with a letter       |
| `identities → kind`   | string | `shared`                   | `person` or `shared`                                                                      |
| `identities → name`   | string | the person's name, or `id` | The name on the chip and the lane                                                         |
| `identities → person` | string | -                          | A `person.*` entity, whose name and picture a person takes                                |
| `identities → color`  | string | a color fixed by `id`      | The color everything under it draws in                                                    |
| `identities → label`  | string | the person's picture       | The mark everything under it draws, read as a calendar's `label` is                       |
| `belongs_to`          | string | -                          | On a calendar entry or a to-do list: the `id` of the person or shared space it belongs to |

- **In the visual editor**, **+ Add** on the overview adds a person or a shared space: choose
  **Person** or **Shared Space**, give it a name, for a person their **Home Assistant Person**, and
  pick any number of its calendars and lists under **Calendars & Lists**, or none. **Icon & Color**
  starts on **Automatic**. **Add Anna** writes it all as one step and opens Anna's page.
- **A plain calendar is added as before.** Leave **Shared Space** chosen, pick one calendar and no
  name, and **Add Holidays** puts it on the card on its own.
- **A person needs no calendar or list.** Café staff who only take to-dos are people with nothing
  under them. They still get a chip, ahead of the others, on a card whose lists take assignees;
  see [Assigning To-dos](#assigning-to-dos).
- **Linking a Home Assistant person** gives a person that person's name and picture. It changes
  nothing about who can see the card or a calendar; that is each calendar's own
  [Who Sees It](/features/core-settings#showing-a-calendar-under-conditions).
- **A calendar or list that belongs to no one** is its own, as Holidays is here, and reads exactly
  as it did on a card without people.

::: details Ids, Kinds & Typos

- The editor writes the `id` once, from the name, and keeps it when the name changes, so every
  `belongs_to` stays right. Hand-written ids must be unique on the card.
- An identity without `kind` reads as `shared`, so no list becomes someone's alone by accident.
- A `belongs_to` naming an `id` the card does not have is ignored, and the calendar's page in the
  editor says so: a typo never moves a calendar or a list.
- `identities` written under `overlay:` is ignored; the full-size card reads the card's own.

:::

## 🎨 One Look, One Lane & One Chip

A person, or a shared space with a `color` or a `label`, gives everything under it one color, one
mark, one lane and one chip in the calendar filter. Anna's two calendars and her list share her
pink and her face, sit in one lane wherever [lanes](/features/lanes) are drawn, and hide and show
together behind one Anna chip.

```yaml
identities:
  - id: anna
    kind: person
    name: Anna
    person: person.anna # her picture, as the mark and on her chip
    color: '#e91e63'
  - id: ben
    kind: person
    name: Ben # no color: one fixed by his id; no picture: his initial on the chip and lane
```

| A calendar under a person or a shared space with a look… | Options                                                                                                 |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| takes the identity's                                     | `accent_color`, `label` and its modifiers, `lane`, `show_in_legend`, `hidden_by_default`                |
| keeps its own                                            | `name`, the title `color`, `text_scale`, `visibility`, `private`, every filter and every display option |

- **A person always has a look.** Their `color`, else one fixed by their `id` from Home
  Assistant's theme colors; their `label`, else their Home Assistant person's picture. Without a
  picture, the chip and the lane header show their initial and their events carry no mark.
- **`label: none`** gives a person, or a shared space with a `color`, a color and no mark. On a
  shared space without a `color` it leaves no look, and the space groups.
- **`home-assistant`** as an identity's `color` or `label` follows its first calendar's or list's
  color or icon in Home Assistant, as it does on a calendar.
- **A calendar's own look rests, it is not lost.** Its `accent_color`, `label` and `lane` stay in
  the YAML and are back the moment it leaves the identity.
- **Chips come in the order of the calendars and lists**, the first calendar of each identity
  deciding where its chip goes. A person's chip with lists still splits into their calendars and
  their lists in the filter menu, as a calendar with linked lists always has.
- In the editor, a calendar's page under Anna says **Belongs to Anna** and what she gives it,
  with **Edit Anna**, and leaves out the settings she decides. **Person or Shared Space** on that
  page moves it to someone else, or back to **None**.

::: details Identity Options Read Like a Calendar's

`label_type`, `label_icon_color` and `label_image_size` work on an identity as on a calendar, and
so do a template and `home-assistant` in `color`. An identity's `show_in_legend: false` leaves its
calendars and lists out of the filter, and its `hidden_by_default: true` starts them hidden. Every
option is in the [reference](/reference/configuration#people-shared-spaces).

:::

## 🗑️ One Chip for Several Calendars

A shared space with neither `color` nor `label` groups: its calendars share one chip in the
calendar filter, while each keeps its own color, label and lane. Two bin calendars become one
**Bins** chip, without a face, which the filter menu describes as **From Paper and Rest**.

```yaml
identities:
  - id: bins
    kind: shared
    name: Bins
entities:
  - entity: calendar.bins_paper
    belongs_to: bins
    accent_color: '#2196f3'
  - entity: calendar.bins_rest
    belongs_to: bins
    accent_color: '#795548'
```

- The chip takes the color of its first calendar the viewer sees.
- In the editor, **+ Add** with **Shared Space** suggests **Birthdays** where Home Assistant has
  Google's birthday calendars: **Use Suggestion** fills in the name and those calendars, and
  **Add Birthdays** puts them under one chip, without a color of its own.
- A shared space with a look is one lane; one without a look leaves each calendar its own.

## ☑️ Lists That Belong to Someone

A to-do list under a person is theirs alone: every to-do on it is theirs, so it is never
assigned to anyone else. A list under a shared space is everyone's, and takes
[assignees](#assigning-to-dos).

```yaml
todo_lists:
  - entity: todo.anna
    belongs_to: anna # Anna's chores, in her color, lane and chip
  - entity: todo.household
    belongs_to: household # the household's, which can be handed to Anna or Ben
```

- **A list linked to a calendar comes along.** `todo.anna` with `link_calendar: calendar.anna`
  belongs to Anna once every entry of `calendar.anna` does, without a `belongs_to` of its own. A
  list with its own `belongs_to` stays where that puts it.
- **The link keeps what it gives besides a look**: the calendar's conditions, where the list has
  none of its own, and its text size. Putting a list under someone never shows it to more people.
- In the editor, a list that came along says **Chores comes with Anna. Every to-do on it is
  Anna's.**, with **Put It Under…** to give it to someone else, such as Household, and
  **Unlink It** to take it off the calendar and keep the look the link gave it. Where the link
  also gave it conditions or a text size, Unlink says what goes and waits for a yes.

## 🙋 Assigning To-dos

A to-do on a shared list can be handed to the card's people, and shows their faces on every
surface. Assigning turns itself on once the card has a person and a shared list that keeps notes;
`todos → assignees: false` turns it off. The person picker lists every person on the card, those
with no calendar or list among them.

```yaml
identities:
  - { id: maya, kind: person, name: Maya, person: person.maya }
  - { id: ben, kind: person, name: Ben }
  - { id: cafe, kind: shared, name: Café, label: mdi:coffee }
todo_lists:
  - entity: todo.cafe
    belongs_to: cafe # Maya and Ben can each be given its to-dos
```

- A to-do is assigned in its details, under **Assigned to**. Who it is for is stored in a line of
  its notes, which other apps show as text; see [Assignees & Priority](/features/todos#assignees-priority).
- A person's own list takes no assignees: model it as a shared space if several people work it.
- A person linked to a Home Assistant person is assigned as that person, so every card in the
  house that lists them agrees. One without is assigned by the card's `id`, so two cards sharing a
  list should use the same ids, or better, link the people.

## 🎯 Showing One Person

On a card with people, the calendar filter can show one person and nothing else: **Only** at
the start of the chips, or **Only** on a row of the filter menu, shows Maya's calendars and lists
and every to-do handed to her, and hides the rest. **Show all** brings back everyone.

- Only never changes the chips' own choices: leaving it returns them as they were.
- A person's chip off hides their own to-dos on shared lists, and keeps a to-do they share with
  someone whose chip is on.

The full rules are under
[Showing One Person With Only](/features/header-toolbar#showing-one-person-with-only).

## 🔁 Turning Existing Calendars Into People

A card written before people and shared spaces already shows each person's picture on their
calendar. The visual editor offers to make each such calendar that person, so its chip gains the
face while everything else looks as it did. Nothing is written until you press **Apply**.

- **The line.** While calendars on the card show a `person.*` picture Home Assistant holds, the
  overview says so under the Calendars heading, as in **2 calendars look like people**, with
  **Review** and **Not Now**. Not Now is remembered in this browser until another calendar gains a
  picture; the review stays under **More**.
- **The review** shows each calendar's chip, lane and color now and after. Those under **Ready**
  change only the chip's face, and are picked. Those under **With Other Changes** say what else
  would change, such as a lane that would be renamed, and are not picked. A picture on several
  calendars offers **Leave As It Is**, **One Person Each** or **One Person**.
- **Apply** writes `identities` and a `belongs_to` on each calendar and on each list that comes
  with it, as one step **Undo** takes back. The person takes the calendar's color as it is drawn
  now, the card's accent where the calendar has none of its own. Nothing is removed or reordered.
- **One calendar at a time**, a calendar's page with a person's picture offers **Make Ben a
  Person**, and a shared space without a look whose calendars all show one picture offers **Make
  Anna a Person**, each with the same before and after.

::: details What Is Never Offered

- A calendar whose picture Home Assistant does not hold: its chip would gain an initial instead.
- A calendar with an entry already under someone, and a list on its own.
- A calendar's name, lane or color is never taken as evidence of a person, only its picture.
- Applying changes the card's configuration, so each device starts over once with which calendars
  are shown, the open layout, the to-do view and the sidebar.

:::

## 👯 One Home Assistant Person Twice

Two identities may link the same Home Assistant person, such as **Anna** and **Anna · Work**,
each with its own color, chip and lane. Give the second its own `label`, so its chip reads apart
at a glance.

```yaml
identities:
  - { id: anna, kind: person, name: Anna, person: person.anna, color: '#e91e63' }
  - id: anna_work
    kind: person
    name: Anna · Work
    person: person.anna
    color: '#757575'
    label: mdi:briefcase
```

- She is one person to assign: the picker offers her once, and her to-dos show while either of her
  chips is on.
- Her second identity's page in the editor says so.

## 📚 Every Option

Every option of `identities` and of `belongs_to` is in the configuration reference.

**→ [People & Shared Spaces in the configuration reference](/reference/configuration#people-shared-spaces)** — every option of `identities`.
**→ [Per-Entity Options in the configuration reference](/reference/configuration#per-entity-options)** — `belongs_to` on a calendar.
**→ [To-dos in the configuration reference](/reference/configuration#to-dos)** — `belongs_to` on a list, and `todos → assignees`.
