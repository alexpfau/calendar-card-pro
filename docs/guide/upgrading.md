# Upgrading & Going Back

v7 keeps every card written for v6 working, and so does v6 for v5. A release still changes
some things on a card you already have, and this page lists them, newest first: v8, then v7.2's
profiles, then v7, then v6. It also says what the visual editor changes when it first opens an older card,
and how to go back to the previous version if you need to.

## 📐 Upgrading From v7 to v8

### Before You Try v8

You can go back to v7 as long as you haven't saved a card in v8's visual editor. Installing v8, or
only opening a card in the editor, changes no YAML, and v7 draws the card as before.

**A card you saved in v8's editor can't be shown by v7.** In its place v7 says "This card was saved
with a newer version of Calendar Card Pro. Update Calendar Card Pro to view it." There is no way to
turn such a card back but your own copy of its YAML, so keep one before you edit:

1. Open the dashboard, then **Edit dashboard → ⋮ → Raw configuration editor**.
2. Copy everything into a file.
3. To go back, install v7 again and paste the card's old YAML in the same editor.

### Editing a Card No Longer Resets Every Device

Until v7, any edit of a card brought every device back to how the card was set up. Now each device
keeps the layout, hidden calendars and other choices made on it, and an edit takes only the choice
about the setting you changed; see
[What Each Device Remembers](/features/header-toolbar#what-each-device-remembers). To bring a device
back, turn on the [reset button](/features/header-toolbar#resetting-the-card), `toolbar → reset`, and
press it there. Choices made with v7 come along. If you edit the card before a device has shown it
with v8, they do where the device has shown it with v7.3; a device that comes from v7.2 or older
starts over once.

### A Tap on a Day Opens It

In every layout, a tap on a day's date, and in a wide month anywhere on the day, shows
[that day large inside the card](/features/actions#opening-a-day), with one press to come back. Before,
such a tap did nothing until you gave it something to do. A card with a `day_tap_action`, or with a
`tap_action` that does something, keeps it; with `day_tap_action: add-event`, only the date opens the
day, and the rest of it goes on adding. A `hold_action` alone does not turn it off.

In a narrow month a tap still selects a day, and a tap on the day already selected now opens it.

**If you chose Nothing for Day Tap Action in v7's visual editor,** the card opens days now too: the
editor wrote nothing for that choice, so it reads as a card that never chose. To turn it off, choose
Nothing again on the **Taps & Refresh** page, or write it yourself:

```yaml
day_tap_action:
  action: none
```

**At full size, a tap on a day opens it too,** where it used to add an event, whatever the card's own
`tap_action` does. A tap on one of Grid's hours or on its all-day row still adds. To add by a tap on a
day's empty space as before:

```yaml
overlay:
  day_tap_action:
    action: add-event
```

### Full Size Opens the Way You Left It

[Full size](/features/actions#opening-the-card-full-size) opens again in the layout last picked there
on that device, with its number of days and its lanes. Before, it always opened as `overlay` says. It
still does on a day you press, and on a device where nobody picked anything.

### Every "+N" Opens the Day Panel

The "+N" among Grid's hours did nothing before; it opens the Day Panel now, as every "+N more" does.
The panel lists the whole day, events that are over included, and ends in **Open Day**, except on a
card whose height leaves no room for a day.

### A Trip on Each of Its Days Says Which Day It Is

Where a card shows a long event on every day it covers, as Columns do by default and a List does with
`split_multiday_events: true`, [each day now says which one it is](/features/multi-day-events#how-each-day-is-shown),
"Day 2 of 3" in place of "All day", and in a List the later days are short, without the location,
description or countdown. To hide the time row on the days of an all-day trip, write
`show_multiday_allday_time: false`, where `show_single_allday_time` did it before. A List without that
line shows a long event once, as it did.

### Week Numbers No Longer Make the Month Narrow Sooner

A Month card with [week numbers](/features/month-view#week-numbers) now turns narrow at the same
width as one without. From 594 to 615 pixels wide, such a card opened in the
[narrow month](/features/month-view#the-narrow-month) before and opens in the wide one now, and a
card that a resize made narrow turns wide again from 622 pixels instead of 644. A Month card without
week numbers keeps its form at every width. With or without them, the month also opens wide from 594
pixels when you switch to it, even if the card was narrower earlier while it showed another layout.

To keep the narrow month at those widths, set the month's Minimum Day Width to 84. The month is then
wide from 622 pixels and, once narrow, again from 650:

```yaml
view: month
show_week_numbers: iso
month:
  min_day_width: 84
```

A card from 616 to 621 pixels wide, which was wide before, turns narrow with that value. Written in
YAML, `min_day_width: 83.14` brings back the old widths, 616 and 644, to the whole pixel.

### Everything That Scrolls Fades at Its Edges

A card with a fixed height, a menu, a popover or the to-do sidebar now
[fades where more waits](/features/layout-appearance#where-more-waits), at the top as well as the
bottom. The narrow month at full size loses the "+N more" that floated over its list: the fade at
the list's foot says the same. There is nothing to set, and no layout moves.

### Grid Keeps Everyone on a Narrow Card

A Grid with [lanes](/features/lanes) turned into a list where one day had no room for every lane, as
on a phone in a big family. It now stays a Grid: it shows one day with every lane in it, and you
[swipe sideways to see the rest](/features/lanes#how-narrow-a-lane-may-be).

If you would rather see the list on such a card, set the fewest days Grid may show to two:

```yaml
time_grid:
  lanes: true
  min_days_to_show: 2
```

### Grid Names Its Lanes

A Grid with [lanes](/features/lanes) now names each lane under every date, by its profile's avatar and
name, and the events in it leave the avatar out. On one day, each lane also has its own all-day events,
to-dos and overdue count. To draw it as before:

```yaml
time_grid:
  lanes: true
  lane_headers: never
```

Each lane is also at least 56px wide over several days, so that a short name fits, where it was 40px.
Your card keeps the 40px, and the days it shows, as long as its Grid draws lanes already. Where you
turn lanes on later, or in a new card, fewer days may fit. To fit more:

```yaml
time_grid:
  lanes: true
  min_lane_width: 40
```

### One Day in Grid Opens at Now

A Grid with a height of its own that shows one day opened its hours at `start_time`. Today now opens
an hour before now and moves on with the time, and any other day opens at its first event, so a card
on the wall shows the evening without a press. A place you scroll to is kept while that day stays.

### Grid's All-Day Band Leaves the Hours Their Room

In a Grid with a height of its own, the all-day band takes [at most a third](/features/grid-view#how-tall-an-hour-is)
of the events area, so the hours keep their room. Where that leaves out an event, the band's last row
counts it.

### `lane: false` Means Across All Lanes

With [lanes](/features/lanes) on, the to-dos of a list without a lane left the days and stood in the
sidebar alone. They now run [across all the lanes](/features/lanes#across-all-lanes), on their day and at their
time, in Grid, List and Day Cards. To keep a list off the days, as before, turn it off there:

```yaml
profiles:
  - name: Shopping
    lane: false
    todo_lists:
      - entity: todo.shopping
        show_in_calendar: false
```

`lane: false` now takes a profile's calendars out of the lanes too. On your card they keep the lane they had:
the line is taken away from a profile with calendars, and its to-dos join them there. In a new card, or if you
write the line again, its events run across all the lanes.

### One Day With Lanes Keeps the To-do Sidebar

Grid showing one day with lanes hid the to-do sidebar wherever the lanes didn't all fit beside it. From a
card 720 pixels wide on, it now opens by itself while more than half of the lanes, and two at least, stay whole
beside it; the others are a sideways scroll away. Where fewer would, it stays closed, and its button opens it
while two lanes fit.

### Overlapping Events in a Narrow Grid Keep a Title

Events at the same time share a day's column. In a narrow one, or with low hours, none of them had room for
its title. As many as can show one are drawn now, from the first on, and a "+2" beside them stands for the
rest; press it to see the day.

### A Short Event in Grid Shows When It Starts

A long title took every line of a short event, and its time was left out. The title now takes two lines, then
the start time takes one, and the rest of the title follows where there is room. An event that showed its
time still does.

### A Low Grid Keeps Two Hours in View

In a card about 250 pixels tall, Grid's dates and all-day events left a sliver of the hours. Where less than
two hours would be left, each date now takes one line, and a count beside it stands for the day's all-day
events; press it to see them. A card that grows with its events stays as it was.

### A To-do You Can't Check Off Has a Lock

A to-do of a list that takes no changes showed a thin circle that did nothing. It now has
[a lock](/features/todos#what-each-list-can-do) in its place, in every layout, the sidebar and the
To-dos view. Pressing it still opens the to-do's details.

### A Low Card Keeps Its To-do Sidebar Inside

Beside the to-do sidebar, a card lower than about 400 pixels cut its events off at the bottom, and
nothing scrolled to the rest: up to six rows on a Sections dashboard, or a small `card_height` or
`card_max_height`. The sidebar and the calendar now end inside the card, and each scrolls. The sidebar shows
fewer to-dos at once there. Every taller card, and every card that grows with its events, stays as it was.

### List & Day Cards Share One Entry

The [layout switcher](/features/header-toolbar#switching-between-layouts) now offers Agenda, Grid,
Month and Year. List and Day Cards are two ways to draw the Agenda, and a
[mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn) beside the date picks between
them, along with the number of days or weeks and Grid's lanes. A card that turns the layout switcher off
gets no mode button either. To take it away beside a switcher, or to have it without one:

```yaml
toolbar:
  show: true
  mode_button: false # or true, where view_switcher is false
```

### The Layout Switcher Offers Year

A card with a [layout switcher](/features/header-toolbar#switching-between-layouts) gets one entry more,
[Year](/features/year-view): twelve months at once, a row each. The card opens in the same layout as
before, and nothing of a year loads until someone presses the entry. With four entries the switcher
needs more room, so on a narrower card its words turn into pictograms, and those into one button,
a little earlier than before.

A card that already names its layouts in `view_switcher_layouts` stays as it was. To leave Year out
of another card, uncheck **Year** under **Layouts in Switcher** on the editor's Start & Layout Switcher page,
or name the other layouts, and `todos` too on a card with to-do lists:

```yaml
toolbar:
  show: true
  view_switcher_layouts: [list, column, grid, month]
```

The [full-size card](/features/header-toolbar#opening-the-card-full-size) offers Year as well, and has a list of its own under
`overlay → toolbar`.

### Low Day Cards Turn Into a List

A Columns card with a fixed number of rows on a Sections dashboard shows a list where the rows leave
hardly any room under the dates. With a toolbar with arrows, a card wide enough for one or two days needs
five rows for its columns, and a wider one four. The same holds at full size and in a panel view with a `card_height`. A card that grows with
its events doesn't change. To see Day Cards again, give the card another row; see
[Cards Too Low for Day Cards](/features/column-view#cards-too-low-for-day-cards).

### Lanes in Columns Show Two Days on a Phone

A Columns card with [lanes](/features/lanes#a-row-per-lane-in-column-view) had room for one day on a phone,
beside the names. Each name now stands over its row, so two days fit from about 340 pixels. That holds
below about 420 pixels; a wider card keeps the names at the start. There is nothing to
set. A card with `min_days_to_show: 2` in `column:` drew a list there and draws its lanes now.

For one day at a time as before, press **−** in the
[mode button](/features/header-toolbar#choosing-how-a-layout-is-drawn)'s menu on that device. A card
that sets `min_days_to_show: 2` has no **−** there until you remove that line.

### Lanes in Columns Have Plain Dates

The dates over a Columns card's [lanes](/features/lanes#lines-between-lanes) no longer sit on a gray band.
They look as they do without lanes, with the line under them, and the card is 9 pixels shorter. The band
over a list's lanes stays.

### A Shortened Month Has No Dot

Where a heading shortens its month, on a narrow card or in the
[month's name in a list](/features/layout-appearance#naming-the-month-on-its-rule), it now uses the short name the
days carry: "Dez 2026" in German rather than "Dez. 2026", and in Portuguese rather than "Dez. de 2026".
There is nothing to set.

### The Calendar Filter Needs Something to Choose

The [calendar filter](/features/header-toolbar#showing-hiding-calendars) is on by default with the
toolbar. It now shows only where a card has two or more calendars or to-do lists to hide:

- **A card with one calendar loses the filter's button**, and its chip under `legend: chips`. If a
  device hides that calendar, or the card starts it hidden, the button stays there.
- **A card with one profile draws the button under `legend: chips` too**, in place of its one chip.
  The menu lists that profile's calendars and lists directly.
- **A card of to-do lists alone gains the button** from two lists on, where it had none before when
  each profile held a single list. `legend: false` takes it away:

```yaml
toolbar:
  show: true
  legend: false
```

### Four Rare Lines Mean Something Else

Beyond the changes above, v8 reads every older card as v7.3 did, with four exceptions. None of them is a line the visual
editor of v7.3 writes on a card of its own, except the first.

**One day at full size is the day of the layout it opens in.** This card opens full size on one day
in Grid, as before. Switch to another layout there, and it shows the days it shows on the card, not
one:

```yaml
entities:
  - calendar.family
overlay:
  view: grid
  days_to_show: 1
```

For one day in every layout at full size, write `days_to_show: 1` in each layout's block under
`overlay:` as well, such as `overlay → list → days_to_show`.

**`time_grid`, `agenda` and `year` are layouts now.** v7.3 knew no such `view` and opened List. A
card with this line opens Grid:

```yaml
entities:
  - calendar.family
view: time_grid
```

**A day's tap set to `overlay` is left out.** v7.2 dropped that action after its betas, so the line
ran nothing. At full size, a tap on a day now opens the day there, as on any card:

```yaml
entities:
  - calendar.family
overlay:
  day_tap_action:
    action: overlay
```

**A version inside `overlay:` is ignored.** A card has one format, and the `config_version` at the
top says which. With this line, v7.3 asked for a newer version at full size, and v8 opens the card:

```yaml
entities:
  - calendar.family
overlay:
  config_version: 8
```

### The Visual Editor Saves a New Format

The editor opens a card from any earlier version without a word and without a change. The first
change you make and save writes the whole card in v8's format, with `config_version: 8`, a
`card_id` and a block per layout; see [Adopting the Layout Format](/features/editor#adopting-the-layout-format). The card
looks as it did. v7 can't show a card saved this way; see [Before You Try v8](#before-you-try-v8).

### One More File for Manual Installs

What a press on the card opens, an event's details, a day's panel, search, the date picker and full
size, now comes in a file of its own, `dialogs.js`, beside `calendar-card-pro.js`. An install
through the Marketplace or HACS downloads it for you. A manual install needs three files where v7
needed two, all from the same release: `calendar-card-pro.js`, `dialogs.js` and `editor.js`. Without
`dialogs.js`, or with one from another release, the card draws as usual, but a press only shows
"Couldn't load: dialogs.js". See [Installation](/guide/installation#manual-installation).

## 🪪 Upgrading to Profiles in v7.2

v7.2 puts a card's calendars and to-do lists under [profiles](/features/people). A card written
for an earlier version keeps working: the card reads its `entities`, `todo_lists` and
`identities` as profiles each time it loads, in memory, and your YAML stays as it is. The few
things that look different, such as avatars on the filter's chips and lists in profile order, are
listed under [Older Configurations](/features/people#older-configurations). What else v7.2 changes on
a card you already have, such as a new to-do that starts without a date, is under _Changes to
Existing Cards_ in the [release notes](/RELEASE_NOTES#calendar-card-pro-v720).

### Conditions Belong on the Profile

If you move a card from `entities` to `profiles` by hand, move each calendar's `visibility` to its
profile. `visibility` written on a calendar inside a profile does nothing, and the calendar is shown.
The visual editor moves it for you; see [Who Sees a Profile](/features/people#who-sees-a-profile).

### The Editor Writes the New Format

The first change you make to an older card in the visual editor writes its calendars and lists under
`profiles:`, once you press **Save**. Until then nothing is stored, and Undo back to where you
started gives the card back as it opened.

### Update Rather Than Going Back

A card saved with `config_version: 7` is read only by v7.2 and later. v7.1.0 draws a notice in its
place, saying the card was saved with a newer version and asking you to update Calendar Card Pro,
and v7.0.0 and earlier show their error for a calendar that is not found, because neither reads
`profiles:`. So once the editor has saved a card, update every browser and dashboard that shows it
rather than installing an earlier version.

To keep a way back, copy your YAML before you change a card in the visual editor, from the
dashboard's **Raw configuration editor**. A card's own **Show code editor** works too. Pasting that YAML back into an earlier version restores
the card, and a card never saved by the v7.2 editor keeps its old YAML; see
[Going Back to v6.2](#going-back-to-v62) for how to install another version. Either way, a device that
has shown the card on v7.2 starts over with what it remembered, such as hidden calendars, the layout
and the sidebar's width.

## 🚀 Upgrading From v6.2 to v7

v7 adds [to-do lists](/features/todos) beside the calendars and changes how a few things look and
behave on a card that already exists. Nothing in your YAML is rewritten: the editor leaves a
`config_version: 6` card as it is, v7 adds no migration of its own, and no option was renamed or
removed.

### Install the Language File for Manual Installs

The card's own words now live in one file per language, `calendar-card-pro-<code>.js`, beside
`calendar-card-pro.js`. An install through the Marketplace or HACS downloads all of them for you. A manual install needs the card's file for the language the card is drawn in, such as
`calendar-card-pro-de.js` for German; without it the card draws in English. English itself needs
no extra file. A card with [to-do lists](/features/todos) also loads `todos.js`, which a manual
install copies as well. See [Installation](/guide/installation#manual-installation) for the file
list.

### The First Draw Can Wait a Moment

A card waits up to 1.5 seconds before its first draw for the files it needs: its language file,
and `todos.js` where it has to-do lists. On a fast connection that is a few milliseconds and
nothing shows; on a slow one a card draws late rather than first in English and then again. A
file that has not arrived after the 1.5 seconds does not hold the card any longer: it draws in
English, or without its to-dos, and fills in once the file arrives.

### Calendar Labels Lead Banners & Bars

A calendar with a [label](/features/core-settings#available-options-for-entity-configuration-objects)
now shows it before the title on Grid's all-day banners and on Month's multi-day bars, as a line
in the List and Columns views already did. Both used to show the title alone. A calendar with no
`label` draws none.

### The All-Day Band Gives Its Last Row to "+N More"

When the banners of a day do not all fit within [`allday_band_max_rows`](/features/grid-view#all-day-events)
rows, v6.2 dropped the ones past the cap and drew nothing for them. Now the last row of that
day shows "+N more", counting the banners it cannot show, and a press on it opens the
day's panel. That row holds no banner of its own, so a day with "+N more" has one banner row
fewer than in v6.2. A banner is drawn only where every day it spans has room for it, so a long banner that
does not fit on one of its days is counted on each of them. Raise the option to give the banners their rows back:

```yaml
time_grid:
  allday_band_max_rows: 4
```

### Time Fields Step by Five Minutes

The popover's start and end times, and a to-do's due time, now move in steps of five minutes by default.
[`minute_step`](/features/actions#minute-steps) changes that, and `minute_step: 1` brings back
the single minutes v6.2 offered:

```yaml
minute_step: 1
```

### Details Open Beside the Whole Row

A press on an event opens its details beside the event's whole row, its accent bar included, in
Columns, the wide Month's lines, the Day List and the Day Panel, rather than beside the words
you pressed. Where no side of the row has room, they open beside its words, as before. See
[Event Details](/features/actions#event-details).

The [Day Panel](/features/month-view#the-day-panel) also stays open now: a press on an event, or
on the day's name to add one, opens its details above the panel, and Escape or Back returns to
the day. v6.2 closed the panel first.

### A Press in the Narrow Month's Day List Is Stricter

On the narrow Month, a press on the day's name over its list runs
[`day_tap_action`](/features/month-view#the-narrow-month), `add-event` included. Where that day action is active, a press between
or under the list's rows, on a day that has rows, runs nothing, not even the card's `tap_action`,
so a tap that just misses a row never starts a new event or leaves the page. Where the day action
runs nothing, such a press is the card's `tap_action`, as anywhere off the days. A day with no rows
still runs `day_tap_action`, and a tap on a day only selects it.

### Countdowns Move Whole in Columns

A countdown that fits its line now moves under the time as one phrase. Only a phrase wider than
the column wraps between its words, and the middot stays at the end of the line before. v6.2
could wrap the countdown between its words. See
[Progress Bar & Countdown](/features/column-view#progress-bar-countdown).

### Columns Stay Columns on a Phone

With the toolbar's date navigation, a column card now drops days down to one before it draws a
list, where v6.2 stopped at two. A card with [lanes](/features/lanes) therefore shows today with a
row per calendar on a phone, where v6.2 drew a list. A card without date navigation keeps every
day or draws a list, as before. To keep v6.2's two days, set `min_days_to_show` in `column:`:

```yaml
view: column
column:
  min_days_to_show: 2
```

Where a card does draw a list in place of the layout picked, the layout switcher now marks List, so
it always marks what it shows; v6.2 kept marking the layout picked. And the sidebar's Automatic
setting opens it beside Columns or Grid only where three days, or all of a shorter range, stay
beside it, so a week of columns
under about 760 px keeps its days and leaves the sidebar to its button. See
[Showing Fewer Columns on Narrow Cards](/features/column-view#showing-fewer-columns-on-narrow-cards).

A card with `min_days_fallback: cramp` in `column:` or `time_grid:` no longer narrows its days to
fit. Each keeps `min_day_width`, and the days scroll sideways, the hours or each row's name staying
at the start, and a grid's dates stay at the top while its hours scroll, as in any grid; v6.2
squeezed Columns until the dates overlapped, and gave a grid day 2rem and let its dates scroll
away. In the editor, **When Too Narrow** offers three choices: **Keep the days, scroll sideways**
now holds v6.2's **Custom**, with **Down To**, and **Below That** is gone. See
[When Even the Fewest Columns Will Not Fit](/features/column-view#when-even-the-fewest-columns-will-not-fit).

### Layouts Slide in

The new layout slides in from the side of the button you chose, like a page turn. A pick from
the collapsed menu fades in place. With reduced motion on, both changes happen at once.

### The Popover Follows Your Theme's Primary Color

The event popover drew its accent, in Save, links and focus rings, in a fixed blue. It now follows
your theme's `--primary-color`, darkened or lightened only as far as text and rings need to read
on the glass. Browsers that cannot clamp it that way mix it toward black or white, or fall back to
the panel's text color. The search panel's accent follows it the same way. See [Colors From Your Theme](/features/theming#colors-from-your-theme).

### This Weekend Follows Home Assistant's Weekend

If you tried a v7 beta: a to-do's [**This Weekend**](/features/todos#adding-from-a-list) now picks
from the weekend the calendar shades, which follows the country set in Home Assistant, or its
language when no country is set. The betas took it from the card's language, so where the two
disagree, as in an Israeli home running Home Assistant in German, it now picks another day. Set
the country under **Settings → System → Home information** if your weekend comes out wrong.

### Overdue Counts Earlier Days Only

If you tried a v7 beta: a [to-do](/features/todos#today-in-sections) due earlier today no longer
lights the sidebar button's overdue dot or adds to overdue counts. It stays in Today with
**9:00 has passed** and becomes overdue at the start of the next local day. v6.2 did not show
to-dos.

### Going Back to v6.2

v7 saves no new `config_version` and renames no option, so the YAML of a card stays valid for
v6.2. Options v6.2 does not read stay in it, unused: v6.2 draws no to-do lists and has no
`minute_step`. A card with calendars and `view: todos` draws as a list there, and a card built only on to-do lists, with no calendars, shows v6.2's error
for a missing calendar.

To install v6.2.0:

- **Home Assistant 2026.11 or later:** **Settings → Marketplace → Calendar Card Pro → ⋮ →
  Install another version → v6.2.0**. If you chose **Include pre-releases** in the same menu,
  choose **Exclude pre-releases** as well.
- **Home Assistant 2026.10 or earlier:** **HACS → Calendar Card Pro → ⋮ → Redownload → Need a
  different version? → v6.2.0**, and turn off the card's **Pre-release** switch if you turned it
  on.

Then reload the browser. On a manual install, the files v7 added, its language files
(`calendar-card-pro-de.js` and the others), `todos.js` and `zone.js`, stay in the card's folder if
you copy v6.2's files over it; v6.2 never loads them.

## 🔙 Upgrading From v5.3 to v6

v6 keeps every card written for v5 working, but a major release changes some things on a card you
already have. This section lists them, starting with the one that matters most on a shared
screen.

## 💾 Before You Upgrade

Back up each dashboard's YAML first: edit the dashboard, open **⋮ → Raw configuration editor**
and copy everything. Going back to v5.3 is possible, but a card the v6 editor has saved needs a
hand edit to look as it did (see [Going Back to v5.3](#going-back-to-v53)).

## 🔒 Hidden Fields Now Show in the Event Details

Since v6 a tap on an event opens its details, and the details show the whole event: its
location and description included, even where the calendar hides them in its rows.

```yaml
profiles:
  - calendars:
      - entity: calendar.anna
        private: true
```

- **`show_location: false` and `show_description: false`** on a calendar, **Never Show** in the
  visual editor, used to keep that field out of the event details as well as the rows. They now
  hide it in the rows only.
- **`private: true`** is what keeps a calendar's events to themselves: the card shows **Private**
  in place of their title, location and description, in the rows and in the details, and the
  details open read-only. See
  [Keeping a Calendar Private](/features/core-settings#keeping-a-calendar-private).
- **Opening an event with a place in its location** sends that name from your browser to
  Open-Meteo's geocoding service, to draw a map; see
  [Maps & Locations](/features/actions#maps-locations). A private calendar sends nothing.
- **To keep the old tap**, add `event_tap_action: { action: none }`; a tap on an event then does
  what a tap on the card does, and nothing opens.

## 🔄 What Else Changes on an Existing Card

These hold for a card written by hand as well as one the editor saved. Each names the option
that brings the old behavior back.

### A Tap Opens the Event

`event_tap_action` now defaults to `details`, so a tap on an event, or Enter on one, opens it in
the card's popover in every layout. Before, a tap on an event was a tap on the card.

- A tap on an event no longer runs `tap_action`, such as `expand` or `navigate`; the title and
  the space around the events still do.
- Enter on an event no longer runs `event_hold_action`; a hold still does.
- `open_links` no longer draws links in event rows, since the popover has them.
- In Grid, an event on a calendar that allows changes can be dragged to another time, and a
  notification offers Undo for a few seconds after a single event moves.
- Only **Save** keeps a change made in the popover. Closing it with Back, the backdrop or Close
  now throws the change away; in v5 those saved it.
- The popover offers **Edit** and **Delete** where the calendar allows them;
  `allow_event_edit: false` and `allow_event_delete: false` keep it read-only.

To keep a card as it was, add `event_tap_action: { action: none }`, or set **Event Tap Action**
to Nothing on the editor's **Taps & Refresh** page. See
[Tapping an Event](/features/actions#tapping-an-event).

### Columns Give Way a Day at a Time

With the toolbar's date navigation, a column card too narrow for all its days used to turn into
a list as soon as one day did not fit. It now drops one column at a time, always keeping today,
down to two, and draws a list only below that; the arrows and a swipe page to the days dropped.
A card without date navigation still keeps every day or draws a list, as in v5. To keep the v5
behavior with the toolbar, set `min_days_to_show` in `column:` to your number of days:

```yaml
view: column
days_to_show: 7
column:
  min_days_to_show: 7
```

See [Showing Fewer Columns on Narrow Cards](/features/column-view#showing-fewer-columns-on-narrow-cards).

### The Layout Switcher Offers Month

A card showing the toolbar's layout switcher now offers Month beside List, Columns and Grid, and
loads six weeks of events so it is ready to switch. A layout too wide for the card is no longer
dimmed. To offer the three it offered before, and load only the card's own days:

```yaml
toolbar:
  show: true
  view_switcher_layouts: [list, column, grid]
```

See [Switching Between Layouts](/features/header-toolbar#switching-between-layouts).

### Heights in Grid

- Under a short fixed `height`, Grid used to squeeze its hours until events were clipped. An
  hour now stays at least `24px` tall, or `hour_height` where that is smaller, and below that
  the events area scrolls.
- Where a Sections dashboard's Layout tab gives the card a number of rows, Grid fits its hours to
  them.
- While the hours scroll, the day headers and the all-day band stay at the top.

See [Height in Grid View](/features/layout-appearance#height-in-grid-view).

### Colors & Lines

- **The week-number pill** above this week now takes the light wash of today's date tile, with
  its number in a deeper shade. For the v5 look, set:

  ```yaml
  week_number_background_color: 'color-mix(in srgb, var(--primary-color, #03a9f4) 31%, transparent)'
  week_separator_color: 'color-mix(in srgb, var(--primary-color, #03a9f4) 31%, transparent)'
  week_number_color: 'var(--primary-text-color)'
  ```

- **The rule under the date row** in Columns and Grid is the theme's text color at 18%, and
  Grid's day, hour and all-day rules are the divider color at 75%. For the v5 lines:

  ```yaml
  column:
    day_header_separator_color: 'var(--divider-color)'
  time_grid:
    day_header_separator_color: 'color-mix(in srgb, var(--divider-color) 50%, transparent)'
    day_separator_color: 'color-mix(in srgb, var(--divider-color) 50%, transparent)'
    hour_line_color: 'color-mix(in srgb, var(--divider-color) 50%, transparent)'
    allday_band_line_color: 'color-mix(in srgb, var(--divider-color) 50%, transparent)'
  ```

Colors you set yourself are drawn as written. See
[Week Numbers & Visual Separators](/features/layout-appearance#week-numbers-visual-separators)
and [Grid Lines](/features/grid-view#grid-lines).

### No Option Freezes the Old Defaults

`config_version`, which the editor writes, says which layout format a card's YAML is in. It
decides how the editor reads top-level values when it opens a card, not which defaults the card
uses. A card without it gets every change on this page, as one with it does.

Starting in v7.1, a card saved with a newer configuration format shows an update notice instead
of loading its calendars or to-do lists.

### A File per Editor Language

The editor's translations ship as a file per language, such as `editor-de.js` for German. The
Marketplace and HACS install them all. A manual install needs the file for each language its
editor uses; without it the editor opens in English. See
[Manual Installation](/guide/installation#manual-installation).

## ✏️ What the Editor Does on Opening

v8's visual editor opens a card from any earlier version and changes nothing. Your first change
writes the whole card in the current format, and **Save** keeps it; see
[Adopting the Layout Format](/features/editor#adopting-the-layout-format).

- **Weather** written before v6, a top-level `weather:` with an `entity`, becomes
  [weather per layout](/features/weather#weather-per-layout): the entity moves to
  `weather_entity`, and Agenda and Grid each take the old options as their own `weather:`,
  Agenda's for List and Day Cards alike. The card looks the same.
- **A calendar with `show_location: false` or `show_description: false`**, on a card saved before
  v6, is named as the editor opens, with **Make It Private**.

## ↩️ Going Back to v5.3

v5.3 reads a card v6 saved without breaking, but leaves out what it does not know. Five things
need attention.

1. **Private calendars are shown in full.** v5.3 ignores `private: true`, so every title,
   location and description of a private calendar shows again. **Before you go back, remove
   those calendars from the card, or remove the card.**
2. **Weather disappears** from a card the v6 editor converted. Put the top-level block back, with
   the options of the layout you use most:

   ```yaml
   # Saved by the v6 editor
   weather_entity: weather.home
   list:
     weather:
       position: date
       date:
         show_conditions: true
         show_high_temp: true
   ```

   ```yaml
   # What v5.3 reads
   weather:
     entity: weather.home
     position: date
     date:
       show_conditions: true
       show_high_temp: true
   ```

   v5.3 ignores the leftover `weather_entity` and layout `weather:` lines, and v6 reads its own
   again if you come back.

3. **The card loses its height.** v5.3 ignores `card_height` and `card_max_height`, so the card
   grows with its events again. When v6's editor sets **Card Height** to Fixed or Maximum, it
   clears that layout's `height` and `max_height`, so nothing is left for v5.3 to read, and
   v5.3's editor deletes a top-level `card_height` and `card_max_height` when it saves. Add
   `height` or `max_height` back; in v5.3 they size the events area under the header, so set
   them smaller than the whole card by its title and toolbar.
4. **Start hours are ignored.** v5.3 has no `starts_after` or `starts_before`, so a calendar
   narrowed by them shows all its events again, and a calendar listed twice to divide its events
   by hour shows every event in both entries.
5. **The visual editor will not open the card.** v6's editor saves `config_version: 6`, and v5.3's editor shows This Card Uses a Newer Configuration for it. After going back to v5.3, set `config_version: 5` in YAML to edit with v5.3's editor; the card itself keeps working.

A card set to `view: month` opens as a list in v5.3. Everything else v6 added stays in the YAML,
unused, and v5.3's editor keeps it, apart from the top-level heights in point 3.

To install v5.3.0:

- **Home Assistant 2026.11 or later:** **Settings → Marketplace → Calendar Card Pro → ⋮ →
  Install another version → v5.3.0**. If you chose **Include pre-releases** in the same menu,
  choose **Exclude pre-releases** as well.
- **Home Assistant 2026.10 or earlier:** **HACS → Calendar Card Pro → ⋮ → Redownload → Need a
  different version? → v5.3.0**, and turn off the card's **Pre-release** switch if you turned it
  on.

Then reload the browser. The editor's language files (`editor-de.js` and the others) stay in the
card's folder; v5.3 never loads them.

::: details Why Excluding Pre-Releases Alone Does Not Go Back
Excluding pre-releases only stops new ones from being offered. A v6 beta already installed stays
until a newer stable version is out, so pick v5.3.0 under **Install another version** as well.
:::
