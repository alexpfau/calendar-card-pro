# Profiles

A profile is someone or something a card's calendars and to-do lists belong to: Anna, Ben, the
family, the café. Everything under a profile shares one chip in the calendar filter, one lane, one
color and one avatar, and every profile can be assigned to-dos. Order the profiles and you order the
chips, the lanes and the names in **Assigned to**.

## 🪪 Adding a Profile

`profiles` lists the card's profiles, each with its `calendars` and `todo_lists` nested under it.
Anna's personal and work calendars and her list then read as hers at a glance, and the family
calendar and the shopping list as the family's.

```yaml
type: custom:calendar-card-pro
config_version: 7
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
  - id: ben
    name: Ben
    person: person.ben
    color: '#1e88e5'
    calendars:
      - calendar.ben
  - id: family
    name: Family
    avatar: mdi:home
    color: '#8d6e63'
    calendars:
      - calendar.family
    todo_lists:
      - entity: todo.shopping
        name: Shopping
  - calendars:
      - calendar.holidays
```

| Option                  | Type   | Default                                                             | Description                                                                                                                                                |
| ----------------------- | ------ | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`              | list   | -                                                                   | The card's profiles, in order                                                                                                                              |
| `profiles → id`         | string | from `name`, else its first calendar or list                        | Never shown. Assigned to-dos and each device's hidden chips name the profile by it                                                                         |
| `profiles → name`       | string | its person's name, else its first calendar's, else its first list's | The name on its chip, its lane and in **Assigned to**                                                                                                      |
| `profiles → person`     | string | -                                                                   | A Home Assistant `person.*` entity, whose name and picture the profile takes                                                                               |
| `profiles → color`      | string | Automatic                                                           | The color of its chip, lane and avatar, and of every calendar and list under it that sets none                                                             |
| `profiles → calendars`  | list   | -                                                                   | Its calendars, each an entity ID or an entry with [the calendar's own options](/features/core-settings#available-options-for-entity-configuration-objects) |
| `profiles → todo_lists` | list   | -                                                                   | Its [to-do lists](/features/todos), each an entity ID or an entry with the list's own options                                                              |

- **Order is meaningful.** It is the order of the chips, the lanes and **Assigned to**, and where
  two calendars carry the same event and
  [`filter_duplicates`](/features/filtering#filtering-duplicate-events) keeps one, the copy from the
  profile listed first wins.
- **A profile needs no calendar or list.** Café staff who only take to-dos are profiles with
  nothing under them; see [Assigning To-dos](#assigning-to-dos).
- **A calendar alone is a profile too**, as Holidays is here: written without a `name`, it takes
  the calendar's name from Home Assistant, and without a `color` its events keep the card's
  accent, as a calendar on its own always has.
- **Linking a Home Assistant person** gives a profile that person's name and picture. It changes
  nothing about who can see the card or a calendar; that is the profile's
  [Who Sees It](#who-sees-a-profile).
- **In the visual editor**, **Add** on the overview's **Profiles** asks first who or what
  the profile is, then offers its calendars and lists; see [the visual editor](/features/editor).

::: details Ids, Names & Lists Listed Twice

- The `id` never appears on the card. The visual editor writes it once, from the name, when the
  profile is created, and keeps it when the name changes, so to-dos assigned to it stay assigned.
- A profile written without `id` takes one from its `name`, folded to lower-case letters, digits
  and `_`; without a `name`, from its first calendar's or list's entity ID (`calendar.anna_work`
  gives `anna_work`); with neither, `profile`. One that is taken gets `_2`, `_3` and so on, in
  profile order. Written ids are kept first, and a repeated one goes to the profile listed first.
- So a profile without a written `id` changes its id when its `name` changes in YAML to one that
  folds differently, when its first calendar or list changes while it has no `name`, or when two
  profiles that would take the same id swap places. To-dos assigned to it then follow whichever
  profile holds the old id now, or nobody, and a `lane` naming it shares that profile's lane, or,
  where none holds it, becomes a lane of that name. Write the ids, or save
  the card once from the visual editor, which writes every id, before rearranging profiles in
  YAML.
- Two profiles may share a name in YAML; the visual editor warns before giving one a name another
  already has.
- A to-do list sits under one profile on a card: one listed under a second profile is left out
  there.

:::

## 🎨 Name, Color & Avatar

A profile's name, color and avatar mark everything under it. Anna's chip, her lane's header and
each of her events carry her avatar, her picture where her Home Assistant person has one, in her
color.

```yaml
profiles:
  - name: Anna
    person: person.anna # her picture, as her avatar
    color: '#e91e63'
  - name: Ben
    color: '#1e88e5' # no picture: his initial, in his blue
  - name: Family
    avatar: mdi:home
    avatar_size: 1.5em
```

| Option                   | Type   | Default                                 | Description                                                                                                        |
| ------------------------ | ------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `profiles → avatar`      | string | its person's picture, else its initials | A picture's address, an `mdi:` icon, an emoji, one or two letters, a `person.*` entity, `home-assistant` or `none` |
| `profiles → avatar_size` | string | `1em`                                   | How tall the avatar is where it leads a title, as a CSS length such as `1.5em`                                     |

- **Automatic**, with `avatar` left out, is the linked person's picture, else the profile name's
  initials: one letter for one word and two for several, such as **AW** for Anna Work. On a card
  with a single profile, the initials stay off its titles; see
  [Avatars Before a Title](#avatars-before-a-title).
- **Avatars are always round.** Letters are drawn in the profile's color on a disc of that color
  mixed lightly into the card, darkened or lightened only as far as they need to read. An icon or
  an emoji sits on a disc filled with the profile's color, the icon white or black, whichever
  reads more clearly on it, the emoji in its own colors.
- **`home-assistant`** draws the icon Home Assistant holds for the profile's first calendar or
  list. **`none`** draws no avatar before titles or on the chip; a lane's header then shows a
  label of its calendars or lists, or the lane's initials, and a to-do assigned to the profile still shows
  its initials as the assignee's face.
- **The color** colors the chip, the lane's header and the avatar, and every calendar's accent
  and every list's dot under it that sets no color of its own. A
  [template](/features/title-templates#dynamic-calendar-colors) works as on a calendar.
  `home-assistant` gives each calendar under it its own color in Home Assistant, and the chip its
  first calendar's or list's. In the visual editor, choose **Custom…** under the swatches to
  type a CSS color, a theme variable such as `var(--primary-color)`, a template, or `home-assistant`.
- **Every profile has a color.** One that writes none draws an Automatic one: its first
  calendar's own color, or its first list's where it holds no calendar; else, for the first such
  profile holding a calendar, the card's `accent_color`, Home Assistant's primary blue unless you
  set another, so a card of one calendar looks as it always did; else the named color farthest from
  the colors already on the card, leaving out the grays and the palest yellows. Profiles holding a
  calendar choose first, in order, from the calendars' colors alone and never take a color of the
  lists' palette, so adding a list never changes an event's color; profiles of lists alone then
  choose clear of every color. On a card whose `accent_color` is `home-assistant`, a profile
  holding a calendar follows Home Assistant too. Adding, removing or reordering profiles in YAML
  can move the Automatic colors after it; write `color` to keep one.
- **`avatar_size`** sizes the avatar wherever a title has rows of its own: in List and Columns,
  and in Month's Day List and Day Panel. Unset, it is a picture label's size, the text's `1em`.
  One-line entries, such as Month's wide lines, Grid's blocks and its banners, draw it at the
  line's size.
- **Two letters stay two at every size**, on a Month line and a Grid block too, drawn smaller to
  fit the circle, so an avatar written `AB` never reads as one written `A`.
- **A letter is counted as you read it**, its accents, vowel signs and conjuncts with it, so
  `avatar: श्रीक्ष` is two letters and `avatar: zé` draws **ZÉ**. Letters of a script that would
  reach the circle's edge, such as Tamil, Malayalam or Thai with its tone marks, are drawn smaller
  until they sit inside it with the margin the widest Latin letters have.
- **Initials follow the script.** A Thai or Lao word's initial is its first consonant, not a
  vowel written before it, so **เพชร** gives **พ**, and Georgian initials stay as written rather
  than in capitals.

## 🏷️ Avatars Before a Title

Every event and to-do row starts with its profile's avatar, then its calendar's or list's own
[label](/features/core-settings#choosing-how-a-label-is-read). `show_avatar: false` on a calendar
or a list leaves the avatar out there and keeps its label, so a profile's work calendar can lead
with a briefcase instead of her face.

```yaml
profiles:
  - name: Anna
    person: person.anna
    calendars:
      - calendar.anna
      - entity: calendar.anna_work
        show_avatar: false
        label: Work
        label_type: tag # a gray tag reading Work
```

| Option                           | Type    | Default | Description                                                         |
| -------------------------------- | ------- | ------- | ------------------------------------------------------------------- |
| `show_avatar` (calendar or list) | boolean | `true`  | Whether the profile's avatar leads this calendar's or list's titles |

- **A card with a single profile** draws no initials before its titles, since they would repeat
  on every row and tell nothing apart. An avatar the profile writes, a linked person, or
  `show_avatar: true` on a calendar or list still draws, and adding a second profile brings the
  initials back. Every profile counts, one a visibility condition hides and one holding only lists
  included.
- **A lane's header carries the avatar** of the profile it belongs to, and the rows inside drop
  theirs and keep their own labels; see [One Lane per Profile](#one-lane-per-profile).
- **On one line**, as Month's wide entries and Grid's banners and to-dos are, a title keeps at
  least six characters: a tag gives way first, then the avatars, a to-do's assignees included,
  together with an icon or picture label. A label of words stays.
- **Completed to-dos** keep their avatar and labels.
- **`show_labels: false`** in a layout hides the avatars before titles there too. A to-do's
  assignee faces stay, apart from a to-do assigned only to its list's own profile, which looks as one
  assigned to nobody; see [Assigning To-dos](#assigning-to-dos).
- **A row several calendars carry**, merged by `filter_duplicates`, draws each of their profiles'
  avatars, overlapping as a to-do's assignees do: up to three, then "+N".
- **Search results** show the same avatars before their titles: an event's profiles, and a
  to-do's assignees or, while nobody is assigned, its list's avatar. See
  [Searching the Card](/features/header-toolbar#searching-the-card).
- **An event's details** show them before its title as its row does, overlapping for a merged
  row; its Calendar row keeps each calendar's colored dot. See
  [The Event Popover](/features/actions#the-event-popover).

### Telling Profiles Apart Without Avatars

With `show_avatar: false` and no label, a card's events tell their calendars apart by **color
alone**. That is how a card from before v7.2 is upgraded, so that it looks as it did. Someone who
does not see the colors well has nothing else to go by until an event is opened. Two things fix it:

- **Avatars tell profiles apart.** Remove `show_avatar: false`, or switch **Show Avatar** back on
  for the calendar in the visual editor. A card's only profile draws its avatar only where it writes
  one or links a person, or where the calendar sets `show_avatar: true`.
- **Labels tell one profile's calendars apart**, which share its avatar. Give each a
  [`label`](/features/core-settings#choosing-how-a-label-is-read).

A screen reader hears whose each event and to-do is either way, in every layout, the Day Panel,
search and the To-dos view:

- **The profile's name**, whoever its picture shows, and the calendar's or list's own name too
  where the profile holds several: "Anna, Yoga, Class at noon". A calendar named "Anna Work" says
  both by itself.
- **Everyone** an event merged by `filter_duplicates` came from.
- **Whoever a to-do is assigned to**, in place of its list's profile.
- **Once.** Where an avatar or a label already says the name, it is not repeated. A label a
  [rule](/features/filtering#labels-colors-by-words) sets does not count as the name.
- **Not on a card of one calendar or one list**, where it would be the same every time.

## 🛤️ One Lane per Profile

Wherever a layout draws [lanes](/features/lanes), each profile is one: Anna's calendars and her
list's dated to-dos stand in Anna's lane, its header showing her avatar and name. `lane` on a
profile shares a lane with another one, or keeps its lists out of lanes.

```yaml
lanes: true
profiles:
  - id: anna
    name: Anna
    calendars:
      - calendar.anna
  - id: anna_work
    name: Anna Work
    lane: anna # her work events in her own lane
    calendars:
      - calendar.anna_work
  - name: Chores
    lane: false # its to-dos run across all lanes
    todo_lists:
      - todo.chores
```

| Option            | Type            | Default      | Description                                                                                                                                                                        |
| ----------------- | --------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles → lane` | string or false | its own lane | Another profile's `id` to share its lane, a name several profiles share, `others` to start in the lane [Others](/features/lanes#a-lane-for-everybody-else), or `false` for no lane |

- **A lane one profile holds** shows that profile's avatar in its header, and its rows drop theirs.
- **A lane several profiles share**, by naming one profile's `id` or the same free text, shows
  the named profile's avatar, or the free text alone, and each row keeps its own avatar and label,
  so Ben's rows in a shared lane still read as Ben's.
- **`lane: others`** has the profile start in the lane **Others**, which everybody without a lane of
  their own shares. See [A Lane for Everybody Else](/features/lanes#a-lane-for-everybody-else).
- **`lane: false`** draws the profile's events and to-dos across all the lanes. See
  [Across All Lanes](/features/lanes#across-all-lanes).

## 👯 One Calendar in Two Profiles

A calendar can sit under several profiles, each keeping different events of it: Anna's calendar
under **Anna** for everything, and again under **Anna Work** for what reads as work, in a gray
of its own with a briefcase.

```yaml
profiles:
  - name: Anna
    person: person.anna
    color: '#e91e63'
    calendars:
      - entity: calendar.anna
        blocklist: Office|WFH
  - name: Anna Work
    person: person.anna
    color: '#757575'
    avatar: mdi:briefcase
    calendars:
      - entity: calendar.anna
        allowlist: Office|WFH
```

- Each profile reads the calendar through its own entry, with that entry's
  [filters](/features/filtering) and look. A calendar may sit twice under one profile too, as
  [splitting it by event type](/features/filtering#separating-all-day-from-timed-events) does.
- In the visual editor a second place starts as [private](/features/core-settings#keeping-a-calendar-private)
  and as filtered as one the calendar has already, and the editor says so, such as "Shifts (private, as under
  Anna)". Of several it is like a private one, else one everybody sees, else the one that shows the least, or
  the first where their filters differ. Change it on the entry's own page. Who sees a profile belongs to the
  profile, so where only some viewers see Anna, the editor says that
  more of them see the calendar now. **Add Here** on a profile's page asks first, and adds it once you check that.
- Two profiles linking the same Home Assistant person are two profiles to assign: Anna and Anna
  Work are each offered in **Assigned to**, as each has a chip of its own.

## ☑️ A Profile's Lists

A to-do list under a profile is drawn in its color, under its avatar, in its lane and behind its
chip. A list's own options set its name, a color of its own, its label and how large its to-dos
are on calendar days.

```yaml
profiles:
  - name: Anna
    color: '#e91e63'
    todo_lists:
      - todo.anna
      - entity: todo.anna_errands
        name: Errands
        text_scale: 0.9
        label: mdi:cart
```

| Option                                      | Type   | Default | Description                                                                    |
| ------------------------------------------- | ------ | ------- | ------------------------------------------------------------------------------ |
| `todo_lists → text_scale` (under a profile) | number | `1`     | Draws this list's to-dos on calendar days at this multiple of the card's sizes |

- A profile with two or more lists is one block in the [sidebar](/features/todos#the-sidebar),
  its rows from every list in one queue, each naming its list after the title, wherever another
  profile has a list too.
- Every list option is on [To-do Lists](/features/todos#adding-to-do-lists).

## 🙋 Assigning To-dos

Every profile on a card can be assigned to-dos, the staff of a shop and its own lists alike. A
to-do's details offer **Assigned to** with **None** and then every profile, by avatar and name, in
profile order. A press checks or unchecks a profile, so a to-do can go to one profile or several,
and their faces then show on the to-do, overlapping, up to three and then "+N". The [Coffee Shop](/guide/coffee-shop) story is built on it; here its staff without their
shifts:

```yaml
profiles:
  - name: Sami
    color: '#3949ab'
  - name: Kofi
    color: '#00897b'
  - name: Elif
    color: '#c2185b'
  - name: Café
    avatar: mdi:coffee
    color: '#795548'
    todo_lists:
      - todo.cafe_jobs
```

- **Assigned to** shows on lists whose integration keeps notes, on a card with two or more
  profiles. Every profile counts, one that is a single list included: on a card of two plain
  lists, Shopping and Household, a to-do on either can be assigned to Shopping or to Household.
  Who a to-do is for is stored as the profile's `id` in a line of its notes, which other
  apps show as text; see [Assignees & Priority](/features/todos#assignees-priority).
- Someone a profile is hidden from isn't offered it; see [Who Sees a Profile](#who-sees-a-profile).
- Two cards sharing a list agree on assignees when their profiles have the same ids.
- `todos → assignees: false` turns assigning off.
- **Only**, in the calendar filter's menu, shows one profile's calendars, the to-dos assigned to it
  on any list, and those nobody is assigned on its own lists; see [Showing One Profile With Only](/features/header-toolbar#showing-one-profile-with-only).

## 👁️ Who Sees a Profile

`visibility` shows a profile, with every calendar and list under it, its chip and its lane, only
while Home Assistant conditions hold, so one card can show each person their own calendars.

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

| Option                         | Type    | Default | Description                                                     |
| ------------------------------ | ------- | ------- | --------------------------------------------------------------- |
| `profiles → visibility`        | list    | -       | Home Assistant's visibility conditions, for everything under it |
| `profiles → show_in_legend`    | boolean | `true`  | Whether the calendar filter offers its chip                     |
| `profiles → hidden_by_default` | boolean | `false` | Whether the filter starts with its chip off                     |

- **Put the conditions on the profile.** `visibility` written on a calendar inside a profile does
  nothing, and the calendar is shown.
- The conditions are the ones a card's **Visibility** tab takes; every rule for them is under
  [Showing a Calendar Under Conditions](/features/core-settings#showing-a-calendar-under-conditions).
- **Hidden, a profile takes no to-dos either.** For someone who doesn't see Anna, **Assigned to**,
  the filter and search leave her out. A to-do already assigned to her stays hers whatever they
  change in it, and shows them no name for her; with nobody else on it, it reads as not assigned.
- A calendar can be [private](/features/core-settings#keeping-a-calendar-private) while the rest of
  its profile is not: Ben's work calendar shows when he is busy and nothing it says.

## 🔁 Older Configurations

A card written before profiles keeps working as it is. Each time it loads, the card reads its
`entities`, `todo_lists` and `identities` as profiles and draws what it drew before, except for the
changes listed below. The visual editor reads it the same way, and writes `profiles:` once you edit
and save the card.

- **One chip, one profile.** A calendar's entries, with the lists `link_calendar` tied to it,
  become one profile. A list linked to nothing becomes a profile of its own, outside the lanes
  unless it named one, and so does each v7.2 `identities` entry, with what `belongs_to` put under
  it. Entries and lists of one calendar can split into several profiles where they differ in lane
  or conditions, or where a later one lacks a color an earlier one has; where entries disagree on a chip switch, the
  first one written wins. A linked list that kept its own chip while its calendar was left out of
  the filter becomes a profile of its own, so the chip stays.
- **Labels become avatars.** A single picture address, `person.*`, icon, `home-assistant` or emoji
  label that every calendar and list of a profile drew alike, its calendars' pictures at one size,
  becomes its avatar and leaves their labels. Text labels, an emoji joined to words, labels of
  several parts and a picture named by a bare file name stay where they are, and every calendar or
  list that keeps its label gets `show_avatar: false`.
- **What `link_calendar` gave a list**, its calendar's color, lane and conditions, is its
  profile's now, and the text size it took from the calendar becomes its own `text_scale`.
- **Ids** come from each profile's first calendar or list (`calendar.anna` gives `anna`). A
  profile is given a `name` only where one calendar splits into several, so the rest keep reading
  their calendar's name, from Home Assistant where the card wrote none. A v7.2 identity keeps its
  `id`.
- **Nothing that drew is dropped.** A `belongs_to` naming no identity, a `link_calendar` naming no
  calendar on the card, and a list listed twice drew nothing, and the first save leaves them out.

What changes on screen:

- **Chips draw avatars.** Each chip leads with its profile's avatar: a picture, a person's
  picture, an icon or an emoji its calendar drew as a label, else its initials.
- **Labels that became avatars turn round.** A picture label that became the avatar is drawn in a
  circle, an icon or an emoji on a disc filled in the profile's color, ahead of the titles where
  the label drew, or in a lane's header where the lane is the profile's alone; a
  `label_icon_color` written for that icon no longer applies. A `person.*` label for someone
  without a picture shows their initials where it showed nothing. A `home-assistant` label that
  became the avatar draws the icon Home Assistant holds for the profile's first calendar or list
  on all of them, and initials where that one has none.
- **Every profile gets a color.** A profile whose calendars and lists wrote none takes an
  Automatic one, which the card draws as soon as it loads and the editor writes as its `color`.
  The first such profile holding a calendar takes the card's `accent_color`, unless another
  calendar's is written in it, so a card of one calendar looks unchanged. Each later one holding a calendar takes the named color most distinct from the
  calendars' colors, so its events, chip and lane change from the card's accent to that color. A
  profile of lists alone takes the color its first list drew, and a list that drew a color of the
  lists' palette keeps it as its own, where its profile's is another.
- **Lists follow profile order**: each under the calendar it was linked to, then the lists linked
  to nothing, rather than in the order `todo_lists` gave them.
- **Shared lanes name their profiles.** Two calendars that shared a lane by name, such as
  `lane: Anna`, become two profiles in that lane. Its header reads the name alone, and each row
  keeps its own label, where before the header took the first calendar's label and its rows
  dropped it.
- **The filter's button and Only.** A card whose toolbar shows the calendar filter, with two or
  more profiles, offers Only in the filter's menu. With to-do lists or three chips it draws the
  filter's button even where its chips all fit.
- **Assigned to and Priority.** On a card with two or more profiles, which includes two plain
  lists, to-dos on lists that keep notes offer **Assigned to** and **Priority** in their details,
  even where the card draws no filter. `todos → assignees: false` turns both off, unless
  `todos → priority: true` keeps Priority.
- **Lists of one calendar group.** Two or more lists linked to one calendar usually become one
  profile, so they can draw as one block in the sidebar and the To-dos view wherever another profile has a list
  too.
- **A list's `label: home-assistant`** reads the icon of its profile's first calendar, where a
  linked list read its own.
- **Rows name their list** in the sidebar's Today and the To-dos view's sections wherever two lists
  meet, after the due on the line under the title, rather than before it.
- **Full size.** `overlay:` is kept as written, and each calendar its `entities` names that the
  card itself holds is read under the first profile holding that calendar: a `lane`, `show_in_legend` or
  `hidden_by_default` written there is not read, its conditions add to the profile's, and a list
  no longer follows a size it gives its calendar, keeping its own `text_scale`. A full-size card
  can therefore draw its lanes, chips or Who Sees It differently.
- **Notes lines are hidden.** The `CCP-META/1` line in a to-do's notes, which holds its assignees
  and priority, is hidden on every card, and kept as written on every edit that changes neither.
- **Device choices move once.** Each device's hidden chips, Only, layout and to-do choices carry
  over to the profiles the first time the card loads there. An Only whose calendar split into
  several profiles, or on a card that no longer offers Only, starts over showing everyone.

::: details Which YAML Edits Change an Id

On an older card, a profile's id comes from its first calendar's or list's entity ID, with `_2`
and so on where one calendar splits into several profiles. Replacing that calendar or list in
YAML, or reordering the entries one calendar split into, changes the id, and to-dos assigned to
that profile follow whichever profile holds its old id now, or nobody. On a card of profiles, the edits that change an id written
nowhere are under [Ids, Names & Lists Listed Twice](#adding-a-profile). Saving from the visual
editor writes every id once, so they stop moving.

:::

::: details Going Back to an Earlier Version

A card saved in this format is not read by earlier versions: v7.1.0 shows a notice to update
Calendar Card Pro, and v7.0.0 and older show their error for a calendar that is not found. Update
rather than going back; see
[Upgrading & Going Back](/guide/upgrading).

:::

## 📚 Every Option

Every option of `profiles` is in the configuration reference.

**→ [Profiles in the configuration reference](/reference/configuration#profiles)** — every option of a profile, a calendar under it and a list under it.
**→ [Per-Entity Options in the configuration reference](/reference/configuration#per-entity-options)** — every option a calendar takes.
**→ [To-dos in the configuration reference](/reference/configuration#to-dos)** — every option a list takes, and `todos → assignees`.
