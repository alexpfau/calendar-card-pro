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

Where a calendar holds several kinds of event, this card lists it more than once, as blocks that each pick their own events and style. The Family Hub's [calendars](/guide/family-calendar#calendars-event-blocks) go in, with Ben's work calendar added, as eight blocks:

| Calendar                | Holds                                                       | Blocks |
| ----------------------- | ----------------------------------------------------------- | ------ |
| `calendar.anna`         | Anna's own plans                                            | 1      |
| `calendar.ben`          | Ben's own plans                                             | 1      |
| `calendar.leo`          | Leo's daycare and classes                                   | 1      |
| `calendar.work`         | Ben's working hours, a few of them marked `#family`         | 2      |
| `calendar.family`       | what belongs to nobody in particular, a visit or a birthday | 2      |
| `calendar.trash_pickup` | the recycling and trash collection days                     | 1      |

A calendar is a source, not a category. The four calendars that already mean one thing are listed once, unfiltered. A calendar that mixes several kinds of event is split on a reliable word or marker in each event's title, location or description, never into a new calendar.

## 🧩 How the Card Works

### The Same Week, Laid Out as a List

The card shows three days, today first, in List, the mode every card starts in. Finished timed events drop off as they end, and one under way has a green "Now ·" before its time, unless it lasts a full day or longer and runs into a second date. Late in the evening the list starts at tomorrow; add [`show_empty_today: true`](/features/event-content#showing-today-when-it-is-empty) to keep today's row.

Every list row has a label, so the 🎂 and the 🗑️ that the Family Hub's all-day banners need in their titles become labels here, taken out of the titles. The visit keeps its 🧳: its label says whose it is, and the 🧳 says what.

### A Birthday Should Read Like a Name

Grandma's birthday is a yearly all-day event on the Family calendar, _🎂 Grandma's birthday_, with `YEAR=1956` in its description. Once the 🎂 is the label, the title has one thing left to say:

- [`allowlist`](/features/filtering#filtering-by-event-name) claims the birthdays for this block; on the Family calendar, only a birthday has the word in its title.
- [`replace_pattern`](/features/filtering#dropping-a-prefix-from-every-title) deletes the cake and the _'s birthday_. With no `replace_with`, whatever matches is removed, and the `|` lets one pattern remove both.
- The age comes from the `YEAR=1956` marker, as [Birthday Ages & Anniversary Counts](/features/event-content#birthday-ages-anniversary-counts) explains.

So _🎂 Grandma's birthday (70)_ reads **🎂 Grandma (70)** in 2026, and **🎂 Grandma (71)** in 2027 with nothing to edit. A tap opens the birthday titled _Grandma_, without the age, which only the card works out.

### A Reminder That Retires Itself

Collection day is only useful before the truck comes. The trash pickup calendar holds nothing else, so its one block needs no filter, and [`allday_expires_at`](/features/filtering#retiring-all-day-events-during-the-day) retires the row at 11:00. It acts only where finished events are hidden, as a list hides them by default, so it does nothing in the Family Hub's grid ([The All-Day Band](/guide/family-calendar#the-all-day-band)). `replace_pattern: '🗑️ '` takes the emoji out of the title, now that it is the label. For each bin's next pickup on a card of its own, see [Bin Day](/guide/bin-day).

### Errands on the Way Out

A hallway is where the house is left, so the card carries one to-do list, **Errands**: what to take along or do while out, such as the parcel to post or Leo's rain boots for daycare. Each errand with a due date stands on its day among the events, after the all-day pills, led by its 👜 and with a circle to check it off as someone heads out. The list holds errands only; the chores and the shopping list belong on the [Family Hub](/guide/family-calendar#to-do-lists) and [Chores & Shopping](/guide/chores-and-shopping).

- [`show_completed: false`](/features/todos#on-calendar-days) lets a checked errand leave its day after the 3 seconds it can be taken back, as collection day leaves at 11:00.
- An overdue errand's title shows in the overdue color, and today counts them, such as **⊙ 1**, opening a panel of them.
- `views:` leaves out `todos`, which [keeps the To-dos view](/features/todos#the-to-dos-view-full-size-only) for the card opened full size, so the hallway list draws no switcher of its own. The tablet is too narrow for the sidebar, which docks full size wherever there is room.

### Three People, One Card

[`person: person.anna`](/features/people#name-color-avatar) on each person's profile links it to that person in Home Assistant, so her picture leads every title of the profile's calendars, the same faces as on [the Family Hub](/guide/family-calendar#a-face-for-every-profile), so whose evening is booked shows before anyone can read the title. The work profile carries `avatar: person.ben`, so Ben's face is on both work blocks too, and _Busy_ says who without saying what with. The Family, Trash pickup and Errands rows carry `show_avatar: false`, so their own 🎂, 👨‍👩‍👦, 🗑️ and 👜 labels lead them alone.

The three personal blocks filter nothing. A calendar that already means one thing needs no help.

### Busy & Nothing Else

Ben's working hours are on the card, so everyone can see Thursday afternoon is gone, but they read _Busy_ rather than _Roadmap review_. The few the family needs, such as a late finish, a day of travel or the offsite, keep their real title.

The work calendar is listed twice and split on its **description**: [`filter_field`](/features/filtering#matching-the-location-or-description-instead) points `allowlist` and `blocklist` there, and both blocks name one marker, `#family`, which Ben types into anything the family may read.

- The block that **allows** `#family` keeps the real title, so Friday's _Team offsite_ appears by name.
- The block that **blocks** it is [`private`](/features/core-settings#keeping-a-calendar-private), and its titles read _Busy_ through [`replace_with`](/features/filtering#hiding-what-an-event-is-about), which overrides the whole title when no `replace_pattern` stands beside it.
- An event with no description counts as **not matching**, so it lands in the _Busy_ block: the safe default.

Both keep the gray and Ben's face, and both carry `name: Work`, so the filter menu and the popover call the calendar _Work_ rather than whatever the work account calls itself. The rows never show the marker, because descriptions are hidden from them by default, but the popover a tap opens shows the description, marker included, on an event the family may read. Anyone invited can also read it in their own calendar, so mark only events where that is fine. [`days_of_week: weekdays`](/features/filtering#showing-a-calendar-on-weekdays-only) keeps the _Busy_ block off the weekend, so weekend work stays off a family screen, while an event marked `#family` shows on any day, a Saturday flight included.

::: warning A Title Is Not the Only Thing That Leaks
Locations show by default, and _Meeting Room 2_ gives the game away, as does the agenda in a description the [event popover](/features/actions#event-details) a tap opens shows in full. `private: true` on the _Busy_ block keeps both off the card and out of the popover, where each reads Private behind a lock, and nobody can start editing the event there, which would show its real title. The title still reads _Busy_, because a `replace_with` takes the place of Private.

Copy the marker into both blocks exactly. A pattern that is not a valid regular expression filters nothing, so the shareable block would show every work event, with its real title; the visual editor flags such a pattern at its field.
:::

### Why This Works

Every option on a block under a profile's `calendars:` applies to that block alone, so a calendar listed several times is several independent blocks. What the blocks share is their profile's: its avatar, its color where a block writes none of its own, its lane, and its row in the filter, which [`show_in_legend`](/features/header-toolbar#leaving-a-calendar-out-of-the-filter) and [`hidden_by_default`](/features/header-toolbar#starting-a-calendar-hidden) on the profile decide. A calendar's [`name`](/features/core-settings#naming-a-calendar-in-the-card) belongs to the calendar rather than to a block: the first block that sets it names every block, and the visual editor writes it to each, as both Work blocks carry `name: Work`. In the [visual editor](/features/editor#split-this-calendar), **Split This Calendar** turns one block into two: open it from the ⋮ menu on a calendar's page, or from its row under that page's **Which Events**. **All-Day vs. With a Time** gives each kind of event its own block, and **By Words** gives the events whose title, location or description holds your words one block and every other event the other, as the _Busy_ block and its partner do. Before you confirm, a review shows where the calendar's upcoming events land, and Undo takes the whole split back in one step. To add a further block by hand, use **Duplicate** in the calendar's ⋮ menu. The lines above `profiles:` decide how the whole card reads, as [One Voice for the Whole Card](#one-voice-for-the-whole-card) shows. Two rules keep the blocks predictable:

- **Make the blocks complementary.** Within one calendar, each event should match exactly one block. With [`filter_duplicates: true`](/features/filtering#filtering-duplicate-events), blocks that overlap draw an event once, styled by the first of them, so the later block's label and color quietly never apply.
- **Finish with a catch-all.** A block with only a `blocklist` goes last for its calendar and catches what is left over. Without it, an event nobody wrote a rule for never appears, and something missing is very hard to notice.

They are one rule read from either end: **the catch-all's `blocklist` should be exactly the union of the allowlists above it.** The Family calendar allows and blocks `birthday`; the work calendar allows and blocks `#family`. The day they stop matching, an event is drawn twice, in the wrong block's colors, or not at all.

## 🏷️ How the Display Reads

### One Voice for the Whole Card

The lines above `profiles:` apply to every block at once, so a box, a color or a pill means the same thing on every calendar.

- **The toolbar.** [`toolbar: show: true`](/features/header-toolbar) puts the calendar filter, add, for an event or an errand, and refresh in a row of their own, and under them the month, with arrows that page three days at a time. `view_switcher: false` drops the layout switch, so the card stays a list, and [`reset: true`](/features/header-toolbar#resetting-the-card) adds Reset, which appears once someone has paged away or hidden a calendar and puts the hallway back for whoever walks by next.
- **The week, full size.** `overlay: true` in the toolbar adds Open Full Size at the end of the top row, and [`tap_action: overlay`](/features/actions#opening-the-card-full-size) does the same for a tap anywhere but on an event. Either opens the same card over the dashboard, in Grid on seven days, every block included, _Busy_ too; Close, Back or a tap outside it puts the hallway list back as it was.
- **Gaps, rules and tint.** [`event_gap: 6px`](/features/layout-appearance#gaps-between-events) gives every event a box and an accent bar of its own, and `day_separator_width: 1px` draws a rule between the days. [`event_background_opacity: 12`](/features/layout-appearance#visual-styling-colors) tints each box in its calendar's color, and [`event_color: accent`](/features/event-content#event-text-in-calendar-colors) draws each title in a readable shade of it.
- **The times.** [`time_position: title`](/features/event-content#time-beside-the-title) puts each time at the end of its title's line instead of on a row below it, so the three days take less height and the times line up at the right, where a glance can run down them.
- **The pills.** [`allday_badge: title`](/features/event-content#the-all-day-badge) wraps every all-day title in a pill, with its calendar's label inside, and `allday_badge_style: filled` makes it solid. Its color, [`allday_badge_color`](/features/event-content#which-color-it-is-drawn-in), defaults to `accent`, so each pill takes its calendar's color.

::: details The Filter, Paging & Search

- A swipe pages too.
- The filter lists a row for each profile, five rather than eight blocks, each led by its avatar, then the Errands list under **To-do lists**: hiding Work hides both halves of Ben's work, and collection day is for everyone, so [`show_in_legend: false`](/features/header-toolbar#leaving-a-calendar-out-of-the-filter) on its profile gives it no row, so no chip hides it. Hide all, then tick Leo, and the hallway shows Leo's three days with collection day still on them; only **Only**, showing one profile alone, takes it off.
- **Only**, beside each row of the filter, shows that profile alone, with the errands assigned to it in their details' **Assigned to**. See [Showing One Profile With Only](/features/header-toolbar#showing-one-profile-with-only).
- The magnifier finds an event a year back or ahead, such as the next birthday, and searches titles as the card draws them, so a _Busy_ event is found as Busy, never by its meeting's name.

:::

::: details Dates, Weather, Long Titles & All-Day Rows

- [`today_indicator`](/features/layout-appearance#today-indicator) takes any text, so a hallway screen can mark today with the word _Today_ rather than the [date tile](/features/layout-appearance#the-date-tile). A word is drawn over the date column, so give it `today_indicator_size: 13px`, and under `agenda → list` center the date with `date_vertical_alignment: middle` and lift the word above the weekday with `today_indicator_position: '50% 8%'`.
- `date_vertical_alignment: top` puts each date beside its day's first event, and [`weather_entity`](/features/weather#weather-per-layout) with `position: date` under `agenda → list` puts the forecast under each date.
- A hallway list is read in passing, which is why the times sit beside the titles. A title too long for its line wraps, and a time that no longer fits beside it takes a line of its own.
- The pills come out gold for the whole family, purple for collection day, and pink, blue or green for Anna's, Ben's or Leo's own day. A quieter dashboard can use the default `subtle` style, but keep the color `accent`, or the pills stop telling the calendars apart.
- `show_single_allday_time: false` drops the _All day_ row under a one-day pill, and `show_location_allday: false` the location under every pill, once for every block. `show_multiday_allday_time` stays on, because _All day, until Sunday, Oct 18_ carries the end of the grandparents' visit, which the pill cannot.

:::

::: warning Tidying Is Not Privacy
`show_location_allday: false` only tidies the rows. Work events are timed, so it never touches them, and no option that leaves a field out of the rows keeps it out of the popover, where every field an event has shows. Only the _Busy_ block's [`private: true`](/features/core-settings#keeping-a-calendar-private) protects anything. `show_description_allday` sits on the same fault line, and so do a calendar's `show_location: false` and `show_description: false`, which no longer hide anything in the popover since v6; see [Hidden Fields Now Show in the Event Details](/guide/upgrading#hidden-fields-now-show-in-the-event-details).
:::

## 🔀 Variations

### Colors From Home Assistant

Home Assistant holds a color for each calendar. To follow it, set `accent_color: home-assistant` at card level and delete the `color` line from every profile:

```yaml
accent_color: home-assistant # each calendar's color, as set in Home Assistant
profiles:
  - id: anna
    person: person.anna # and no color in any profile
    calendars:
      - calendar.anna
```

Both blocks of a split calendar then share its color. A Local Calendar has none until you give it one, and takes your theme's primary color meanwhile; see [Using the Colors From Home Assistant](/features/core-settings#using-the-colors-from-home-assistant). Keep `duplicate_accent_color` matching the Family calendar, so shared plans still read as the family's.

### Larger Faces & a Work Tag

A face read from across the hall can be larger than the text, and Ben's work can say it is work before anyone reads _Busy_. Add `avatar_size` to each person's profile and to the work profile, and give both work blocks a gray **Work** tag:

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

[`avatar_size`](/features/people#name-color-avatar) draws each face larger, and a title that wraps keeps its later lines clear of it. [`label_type: tag`](/features/core-settings#choosing-how-a-label-is-read) draws the label as a small gray tag after the work profile's avatar, so both work blocks show Ben's face and **Work**, while his own plans keep his face alone. The 🎂, 👨‍👩‍👦 and 🗑️ labels keep the size of the text, and a face inside an all-day pill keeps the pill's height.

### Read-Only Events on a Shared Screen

A tap opens the event in the card's popover, where it can be [changed and deleted](/features/actions#narrowing-what-the-popover-offers) if the calendar allows. The _Busy_ block's events never can, being private; on a screen everyone walks past, `allow_event_edit: false` and `allow_event_delete: false` take both out for the rest. To stop adding too, set `add_event: false` under `toolbar`, which the card opened full size takes as well, and `action: none` for the `day_tap_action` under `overlay:`, because full size adds an event on a tap on one of Grid's hours unless told otherwise:

```yaml
allow_event_edit: false
allow_event_delete: false
toolbar:
  add_event: false # beside the toolbar lines above
overlay:
  day_tap_action:
    action: none
```

Errands stay checkable either way. To keep them from being renamed or deleted, add `allow_edit: false` and `allow_delete: false` under `todos:`; see [Locking a Wall Tablet](/features/todos#locking-a-wall-tablet).

## 🔀 Combining the Techniques

### Shared Plans in the Hallway Agenda

The zoo trip on Thursday is on Ben's and Leo's calendars. [`filter_duplicates: true`](/features/filtering#filtering-duplicate-events) draws it once, with both faces in front of the title, and [`duplicate_accent_color`](/features/filtering#labeling-coloring-shared-events) colors it the Family calendar's gold, as on the Family Hub; see [Gold Means the Whole Family](/guide/family-calendar#gold-means-the-whole-family). The copies have to match exactly, in title, start, end and location.

Every block on this page also works in Grid, apart from the all-day layer, so the [Family Hub](/guide/family-calendar) can take any of them onto its hour axis.

## 📚 Next Steps

- [Family Hub](/guide/family-calendar): the same family's week, on one card for every screen
- [Calendars](/features/core-settings) and [Filtering & Text Replacement](/features/filtering): every per-calendar option
- [Event Content & Display](/features/event-content): the all-day badge and birthday ages
- [Header Toolbar](/features/header-toolbar): the filter, paging, search and refresh
- [To-dos](/features/todos): lists on the days, checking off and the To-dos view
- [Tapping an Event](/features/actions#tapping-an-event): the event popover
- [Configuration Reference](/reference/configuration): every option
- [Example Stories](/reference/examples): every story
