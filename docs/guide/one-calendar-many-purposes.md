# Hallway Agenda

Anna, Ben and their baby son Leo, the invented family of [the Family Hub](/guide/family-calendar), keep a tablet in the hallway that everyone walks past. It shows the next three days from calendars that mix several kinds of event: whose birthday it is, whether the trash goes out, who is out this evening and when Ben is busy, without saying on the screen what his meetings are about. Beside them stand the family's errands, what to take or do on the way out.

## 🖼️ See It

The hallway tablet in use, then as a still: three days of the Family Hub's week, in the same colors, with most of Ben's working hours reading _Busy_.

<video class="clip portrait" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/journey_family_agenda.mp4" poster="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/journey_family_agenda_poster.jpg" width="524" height="848" loop muted playsinline controls preload="metadata" aria-label="A hallway tablet with three days of the family's agenda as a list, with a to-do for Leo's rain boots among its events: a tap on Thursday's Busy row opens a popover that still calls the meeting Busy, showing its time, that it repeats every 4 weeks and the Work calendar, but not its real title; the arrow pages to October 18 to 20, where a Reset button appears beside refresh, and a swipe comes back; the filter menu hides and shows both of Ben's work blocks, with Reset showing while they are hidden; a search for grandma picks Grandma time on Thursday, October 22, and the house button returns to today; and at 11:00 the trash collection pill leaves the list"></video><br>

Tap a _Busy_ row and the popover still calls the meeting _Busy_, page ahead and swipe back, hide and restore both halves of Ben's work from the filter menu, with Reset there whenever the card is not as it was set up, search for Grandma, pick _Grandma time_ and come back to today, and watch collection day leave the list at 11:00.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_family_agenda.png" alt="A three-day family agenda under a toolbar: tinted boxes titled in calendar colors with faces in front and each time at the end of its title's line, to-dos as ringed rows among them with a count of the day's overdue ones beside the date, a rule between the days, all-day events as filled pills with their labels inside, a shared plan drawn once in gold, and Ben's working hours reading Busy" width="600"><br>

Each all-day event is a filled pill: Leo's daycare closure in his green, collection day in purple until it retires at 11:00, the grandparents' visit in the Family calendar's gold. Ben's work says _Busy_, except the offsite he marked for the family.

## 📋 Copy the Card

Replace the entity ids with your own, `weather.home` included, and `todo.errands` with a to-do list that keeps due dates, such as a Local To-do list, and each `person.*` with a person from your Home Assistant. The lines above `profiles:` speak for the whole card, `todos` among them for the errands; under it, each profile holds a person's or a purpose's calendars, its blocks each picking their own events, and the last holds the errands list.

The blocks rely on how the events are written in the calendars:

- **Work events the family may read** carry `#family` in their description, and show on any day. Every other work event reads _Busy_ on weekdays and stays off the card at the weekend.
- **Birthdays** on the Family calendar are yearly all-day events with _birthday_ in their title, written like _🎂 Grandma's birthday_, and the birth year in their description as `YEAR=1956`, from which the card works out the age each year.
- **Collection days** start their title with _🗑️_ and a space, such as _🗑️ Trash collection_.

Change the patterns in the YAML where your calendars write these differently:

```yaml
type: custom:calendar-card-pro
config_version: 8
title: Family
views: [agenda, time_grid, month, year] # To-dos full size alone
days_to_show: 3
filter_duplicates: true # a plan on several calendars is drawn once, with every face
duplicate_accent_color: '#ffb74d' # and in the Family calendar's gold
event_background_opacity: 12
event_gap: 6px
event_color: accent
allday_badge: title
allday_badge_style: filled
time_position: title
show_single_allday_time: false
show_location_allday: false
weather_entity: weather.home
tap_action:
  action: overlay
toolbar:
  show: true
  view_switcher: false
  reset: true
  overlay: true
agenda:
  list:
    date_vertical_alignment: top
    day_separator_width: 1px
    weather:
      position: date
todos:
  show_completed: false
profiles:
  # Anna's own calendar, under her face
  - id: anna
    color: '#ff6c92'
    person: person.anna
    calendars:
      - calendar.anna

  # Ben's own calendar, under his face
  - id: ben
    color: '#03a9f4'
    person: person.ben
    calendars:
      - calendar.ben

  # Leo's own calendar, under his face
  - id: leo
    color: '#66bb6a'
    person: person.leo
    calendars:
      - calendar.leo

  # Ben's work, under his face
  - id: work
    color: '#90a4ae'
    avatar: person.ben
    calendars:
      # the half that is fine to share, on any day
      - entity: calendar.work
        name: Work
        filter_field: description
        allowlist: '#family'
      # everything else — that he is busy, not what with
      - entity: calendar.work
        name: Work
        filter_field: description
        blocklist: '#family'
        replace_with: Busy
        days_of_week: weekdays
        private: true

  # The family calendar, in its gold
  - id: family
    color: '#ffb74d'
    calendars:
      # 🎂 Birthdays — the name and the age, nothing else
      - entity: calendar.family
        label: 🎂
        show_avatar: false
        allowlist: birthday
        replace_pattern: 🎂 |'s birthday
      # 👨‍👩‍👦 Everything else on the family calendar — the safety net
      - entity: calendar.family
        label: 👨‍👩‍👦
        show_avatar: false
        blocklist: birthday

  # 🗑️ Collection day — gone once the truck has been
  - id: trash_pickup
    show_in_legend: false # for everyone, so no chip hides it
    color: '#b388ff'
    avatar: 🗑️
    calendars:
      - entity: calendar.trash_pickup
        label: 🗑️
        show_avatar: false
        replace_pattern: '🗑️ '
        allday_expires_at: '11:00'

  # 👜 Errands — what to take or do on the way out
  - id: errands
    lane: false
    avatar: 👜
    todo_lists:
      - entity: todo.errands
        name: Errands
        label: 👜
        show_avatar: false
```

## 🗂️ Calendars & Event Blocks

Where a calendar holds several kinds of event, this card lists it more than once, as blocks that each pick their own events and look:

| Calendar                | Holds                                                       | Blocks |
| ----------------------- | ----------------------------------------------------------- | ------ |
| `calendar.anna`         | Anna's own plans                                            | 1      |
| `calendar.ben`          | Ben's own plans                                             | 1      |
| `calendar.leo`          | Leo's daycare and classes                                   | 1      |
| `calendar.work`         | Ben's working hours, a few of them marked `#family`         | 2      |
| `calendar.family`       | what belongs to nobody in particular, a visit or a birthday | 2      |
| `calendar.trash_pickup` | the recycling and trash collection days                     | 1      |

**Two rules keep the blocks right:**

- **Each event fits one block.** The last block's `blocklist` names what the ones above it allow: `birthday` and `birthday`, `#family` and `#family`.
- **The last block catches the rest.** It has only a `blocklist`, so nothing you forgot goes missing.

In the visual editor, [**Split This Calendar**](/features/editor#split-this-calendar) makes two blocks of one, and shows which events land in which.

## 🧩 How the Card Works

### A Birthday Should Read Like a Name

Grandma's birthday is a yearly all-day event, _🎂 Grandma's birthday_, with `YEAR=1956` in its description:

- [`allowlist: birthday`](/features/filtering#filtering-by-event-name) picks the birthdays.
- [`replace_pattern`](/features/filtering#dropping-a-prefix-from-every-title) takes the cake and _'s birthday_ off the title.
- [`YEAR=1956`](/features/event-content#birthday-ages-anniversary-counts) adds the age.

So _🎂 Grandma's birthday (70)_ reads **🎂 Grandma (70)**, and 71 next year.

### A Reminder That Retires Itself

Nobody needs collection day once the truck has been. [`allday_expires_at: '11:00'`](/features/filtering#retiring-all-day-events-during-the-day) takes it off the list at 11:00. For each bin on a card of its own, see [Bin Day](/guide/bin-day).

### Errands on the Way Out

One to-do list, for what to take along: the parcel to post, or Leo's rain boots. Each errand stands on its day, and `show_completed: false` takes it away once it is checked off. `views` leaves out `todos`, so the hallway has no list view of its own; [full size](/features/todos#the-to-do-view-full-size-only) has it.

### Busy & Nothing Else

Everybody can see that Ben's Thursday afternoon is gone, but not that it is a _Roadmap review_. What the family needs, such as a late finish, keeps its real title.

His work calendar is listed twice, split on a marker in the **description**, [`filter_field`](/features/filtering#matching-the-location-or-description-instead):

- **The first block** allows `#family` and shows the real title. Ben writes that word into whatever the family may read.
- **The second** has everything else. It is [`private`](/features/core-settings#keeping-a-calendar-private), its titles read _Busy_ through [`replace_with`](/features/filtering#hiding-what-an-event-is-about), and `days_of_week: weekdays` keeps it off the weekend.

An event without a description is in the second block, which is the safe side.

::: warning A Title Is Not the Only Thing That Leaks
_Meeting Room 2_ gives it away, and so does an agenda in the description. Only `private: true` keeps both off the card and out of an event's details. `show_location: false` and the like tidy the rows and hide nothing.

Write the marker the same way in both blocks. Were the first block's pattern broken, it would show every work event by name.
:::

## 🏷️ How the Display Reads

### One Voice for the Whole Card

The lines above `profiles:` count for every block, so a color or a pill means the same everywhere:

| Lines                                                           | What they do                                                                                                                                    |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `event_gap`, `day_separator_width`                              | A box for each event, and a line between the days                                                                                               |
| `event_background_opacity`, `event_color: accent`               | [Boxes and titles in each calendar's color](/features/event-content#event-text-in-calendar-colors)                                              |
| `time_position: title`                                          | [Times at the end of the title's line](/features/event-content#time-beside-the-title), to run an eye down them                                  |
| `allday_badge: title`, `filled`                                 | [A pill for each all-day event](/features/event-content#the-all-day-badge), with its label inside                                               |
| `show_single_allday_time: false`, `show_location_allday: false` | No "All day" and no place under a pill                                                                                                          |
| `tap_action → action: overlay`                                  | A press opens [the week at full size](/features/actions#opening-the-card-full-size)                                                             |
| `toolbar`                                                       | The filter, adding, search and paging, without a layout switch, and [Reset](/features/header-toolbar#resetting-the-card) for whoever comes next |
| `show_in_legend: false` on the trash                            | [No button](/features/header-toolbar#leaving-a-calendar-out-of-the-filter) hides collection day                                                 |

The List shows three days, today first. Late in the evening it starts with tomorrow. [`show_empty_today: true`](/features/event-content#showing-today-when-it-is-empty) keeps today on it.

## 🔀 Variations

### Colors From Home Assistant

To follow the color each calendar has in Home Assistant, set `accent_color` and delete the `color` line from every profile:

```yaml
accent_color: home-assistant
profiles:
  - id: anna
    person: person.anna
    calendars:
      - calendar.anna
```

A Local Calendar has none until you give it one. See [Using the Colors From Home Assistant](/features/core-settings#using-the-colors-from-home-assistant).

### Larger Faces & a Work Tag

```yaml
profiles:
  - id: anna
    color: '#ff6c92'
    person: person.anna
    avatar_size: 1.5em # one and a half times the text's size
    calendars:
      - calendar.anna
  # ben and leo the same way
  - id: work
    color: '#90a4ae'
    avatar: person.ben
    avatar_size: 1.5em
    calendars:
      - entity: calendar.work
        # filter_field, allowlist and the rest as above
        label: Work
        label_type: tag # Ben's face, then a gray Work tag
      # and the Busy block the same way
```

See [`avatar_size`](/features/people#name-color-avatar) and [`label_type`](/features/core-settings#choosing-how-a-label-is-read).

### Read-Only Events on a Shared Screen

These lines keep everybody from changing, deleting and adding events, at full size too. Errands can still be checked off:

```yaml
allow_event_edit: false
allow_event_delete: false
toolbar:
  add_event: false # beside the toolbar lines above
overlay:
  day_tap_action:
    action: none
```

For the errands, see [Locking a Wall Tablet](/features/todos#locking-a-wall-tablet).

## 🔀 Combining the Techniques

### Shared Plans in the Hallway Agenda

The zoo trip is in Ben's and Leo's calendars. [`filter_duplicates: true`](/features/filtering#filtering-duplicate-events) draws it once, with both faces, and `duplicate_accent_color` in the family's gold. The copies must have the same title, time and place.

## 📚 Next Steps

- [Family Hub](/guide/family-calendar): the same family's week, on one card for every screen
- [Filtering & Text Replacement](/features/filtering): every way to pick and rewrite events
- [Event Content & Display](/features/event-content): the all-day badge and birthday ages
- [Example Stories](/reference/examples): every story
