---
title: Release Notes
---

# Calendar Card Pro v7.3.0

**With v7.3 you can read one whole to-do list right beside your calendar.** On a tablet or computer, Calendar Card Pro can show your to-do lists in a sidebar, a panel beside the days. With several lists, each often gets only a row or two there. Now you can turn on the _List Switcher_, a row of small round pictures above the lists. Press **Shopping** before you leave for the store and the sidebar shows everything you still have to buy. Press **All** and every list is back.

Also new: the card opens a calendar of its own when you choose a date, with days large enough for a finger. In Grid, the hour-by-hour layout, you can add a to-do by pressing an hour. When you change a repeating event, one wrong press no longer changes all the later ones too. And the visual editor lets you pick more things you had to type before.

**Coming from v7.2.0? Update as usual; there is nothing to prepare.** A few things [look or work a little differently](https://calendar-card-pro.alexpfau.com/RELEASE_NOTES#what-is-different-after-the-update), and there are [two notes](https://calendar-card-pro.alexpfau.com/RELEASE_NOTES#if-you-installed-by-hand-or-use-card-mod) for anyone who copied the card's files by hand or styles it with card-mod. **Coming from v7.1 or earlier? Copy your whole dashboard before you edit a card.** The steps are in v7.2.0's notes, under [Updating & Editing a Card](https://calendar-card-pro.alexpfau.com/RELEASE_NOTES#updating-editing-a-card).

New to the card? Start with [Your First Card](https://calendar-card-pro.alexpfau.com/guide/usage#your-first-card).

<a href="https://calendar-card-pro.alexpfau.com/features/todos#the-list-switcher"><img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_list_switcher.webp" alt="A family's card with the to-do sidebar beside three days. Above the lists is a row of round pictures: All, Anna, Ben, Household and Shopping. Shopping is pressed and its five to-dos show alone while the other pictures turn gray. A swipe brings Household's five, and All brings every list back" width="600"></a><br>

A press on **Shopping** shows that list alone, a swipe goes back to Household, and **All** brings every list back.

## 🎉 New Features

### ☑️ One To-do List at a Time

- **Press a List to See All of It** - In the visual editor, open **To-dos** under **Layouts** and turn on **List Switcher**. In the sidebar, under **Lists**, you then have a row of round pictures, one for each list or for each person who has several. At each picture's top right is the number of to-dos still open, with an orange dot before it if one is overdue. Press a picture to see all open to-dos on that list, and press it again, or **All**, to see every list. The tablet or computer remembers what you chose. It works in List, Columns, Grid and Month. You need at least two lists, standing beside the days: if yours don't, press the sidebar button at the card's top left. On a phone or in a narrow column there is no room for them. See [The List Switcher](https://calendar-card-pro.alexpfau.com/features/todos#the-list-switcher) (Idea and first version by @jaburges, #1516)

If you write your cards in YAML, this does the same:

```yaml
todos:
  sidebar_list_switcher: true
```

- **Swipe Through the Lists** - On a touchscreen, swipe across the sidebar to go from **Today** to **All** and on through the row, one picture at a time. Swipe the other way to go back. Without the List Switcher, a swipe still goes between **Today** and **Lists**.
- **Anna's Two Lists, One Below the Other** - A _profile_ is a name you can put calendars and lists under in the editor: a person's, or one like Shopping. If Anna's holds a list for errands and one for school, and another profile has a list too, her two share one picture. (If only one profile on the card has lists, each list has a picture of its own.) Press it and you see both lists, each under a small title. If the school list is further down and something on it is overdue, a line at the bottom says so: **School ⊙ 1 ↓**. Press it to go there. See [Each List on Its Own](https://calendar-card-pro.alexpfau.com/features/todos#each-list-on-its-own)

### 📅 A Calendar for Choosing Dates

- **Jump to Any Day** - Press the month at the top of the card, such as **October 2026**, and a calendar opens. Choose a day and the card goes to it. In Month, that day is then marked. To go further, press the month or the year inside the calendar. Until now, your browser's own date picker opened there, and on some wall tablets its days are too small to hit with a finger. If you don't see the month at the top, turn on **Show Toolbar** and **Date Navigation** in the editor, on the page **Card & Header**. See [Paging Through Dates](https://calendar-card-pro.alexpfau.com/features/header-toolbar#paging-through-dates) (Thanks @gorden-hacks, #1463)
- **The Same Calendar in Every Form** - It also opens when you choose a date for an event or a to-do. You can't type a date there anymore, only choose it; a time you can choose or type.

### ➕ Adding & Moving in Grid

- **Press an Hour, Add a To-do** - If a press on an empty hour in Grid already starts a new event, and that card has a to-do list, you can now choose **To-do** at the top of the form instead, as you could after pressing a day in the other layouts. Press Thursday at 16:00, choose **To-do**, and it is due then, or just that day if its list stores no times. If you drag to set how long something takes, the choice is there as well, and the to-do is due where you started. If nothing happens when you press an empty hour, go to **Taps & Refresh** in the editor and set **Day Tap Action** to **Add Event**. Despite its name, it covers the hours too. See [Adding Events & To-dos](https://calendar-card-pro.alexpfau.com/features/todos#adding-events-to-dos) (Thanks @Altmann-ta, #1532)
- **See Where a Short Event Lands** - While you drag an event in Grid, or draw a new one, it now has an outline in its calendar's color. A short event has no room for its times, so until now you couldn't see what time you were dragging it to. It now shows when it would start after its title, such as **Dentist · 13:15**.
- **Not Done Today? Drag It to Tomorrow** - In Grid, you can now drag a to-do to another day, as you can an event. Hold it with a finger for half a second until it lifts, then drag; with a mouse, just drag. A to-do with a time can also go to another hour. One that only has a date, in the row above the hours, goes to the day where you let go and stays without a time. A message then says where it went, and **Undo** puts it back. Its list has to allow changing due dates; Home Assistant's own Local To-do does. See [Moving To-dos by Drag](https://calendar-card-pro.alexpfau.com/features/grid-view#moving-to-dos-by-drag) (Thanks @Altmann-ta, #1532)
- **See It on Its Day While You Type** - The new to-do already stands in the grid, and moves when you change its day or time in the form. New events already did this when you pressed an hour. Now they also do it when you press the date above the hours.

### 🔁 Changing a Repeating Event

- **Choose First, Then Save** - When you change or delete a repeating event, the card asks whether you mean **Only this event** or **This and all future events**. Either button used to act the moment you pressed it, so one wrong press could change or delete every later event. Now you choose one, and nothing happens until you press **Save** or **Delete**. If you drag a repeating event in Grid, the same question comes up. See [Saving & Discarding](https://calendar-card-pro.alexpfau.com/features/actions#saving-discarding) (Thanks @Altmann-ta, #1532)

### ⚙️ The Visual Editor

- **Words, One per Line** - On a calendar's page, **Label & Color by Words** gives events an icon or a color by the words in their titles. You now type each word on a line of its own instead of putting `|` between them. What you have already set up keeps working. See [Label & Color by Words](https://calendar-card-pro.alexpfau.com/features/editor#label-color-by-words)
- **Pick a Rule's Color & Label** - The color for those words is now a row of colors to press instead of a text field. For the label, besides a word, an emoji or an icon, you can now pick a person to use their picture, or give the path of an image, such as `/local/bus.png`.
- **Time Fields for Grid's Hours** - Under **Grid** → **Which Events** → **Hours**, choose when the day starts and ends in a time field instead of typing `07:00`. For midnight, press **End of Day (24:00)**.
- **Type a Profile's Color** - If you know the exact color you want for a profile, press **Custom…** below the colors on its page and type a color code such as `#e91e63`, or a color from your theme, such as `var(--accent-color)`.
- **Labels When You Split a Calendar** - **Split This Calendar** gives, say, a calendar's all-day events a look of their own. For each part's label, you now have the same choices as on a calendar's own page, such as picking an icon or a person.
- **Calendar or List?** - When a calendar and a to-do list are both called Anna, the suggestions under **Add** now say **Add calendar: Anna** and **Add to-do list: Anna**. Both used to say **Add Anna**.
- **Point at a Part, in a Stack Too** - **Pick From Preview** lets you press a part of the card in the preview to open its settings. It now also works if your card is inside a Home Assistant stack, grid or conditional card. See [Pick From Preview](https://calendar-card-pro.alexpfau.com/features/editor#pick-from-preview)
- **More of the Editor in Spanish & Basque** - Five more texts each, such as the names of the grays in the row of colors and the explanation of **Second Calendar**. (Thanks @jokinzengotita, #1811, #1812)

## ⚠️ Changes to Existing Cards

### Updating & Going Back From v7.3

**Update** as usual, in Home Assistant's Marketplace, or in HACS if you still use that instead. Then reload the page on every tablet and phone that shows the card. If a device still shows the old version, close the browser or app and open it again. If that doesn't help, clear its cache.

**To go back to v7.2.0,** install it again:

- **In the Marketplace,** part of Home Assistant since 2026.11: **Settings → Marketplace → Calendar Card Pro → ⋮ → Install another version → v7.2.0**
- **In HACS,** if you still use that instead: **HACS → Calendar Card Pro → ⋮ → Redownload → Need a different version? → v7.2.0**

Then reload the page on each device. What you saved in v7.3 works in v7.2.0 too, the colors, labels and words you picked included, only without the List Switcher. Everything else is as it was before, so take care with repeating events: **This and all future events** acts the moment you press it again.

### What Is Different After the Update

These also change on cards you never edit.

- **The Current Time in Grid** - The line that marks the time now is a little thinner and runs over your events. It used to pass behind their text. On the other days, where it is only faint, it runs over the events too and is a little stronger.
- **"Tomorrow" Instead of a Date** - Tap an event and its time now reads "Tomorrow, 13:00 – 14:00", or "Sat, Dec 26, 9:00 – 10:00". Before, it was "Dec 26, 2026 09:00 – 10:00". It is written in the card's language. If you prefer `09:00`, search for **Pad Hours To Two Digits** in the editor and turn it on. Open a to-do and its due date is written the same way, on one bold line. Press that line to change it.
- **The Month, the Dates & the Times** - The month and the date fields open the card's calendar instead of your browser's date picker, and the time fields open the card's own time picker. The dates in the forms look the way you set them in your Home Assistant user settings, and the times as on the card.
- **Repeating Events** - The card waits for your choice, as described above.
- **To-dos in Grid** - If pressing a spot in Grid adds an event and your card has to-do lists, the form now has **To-do** at the top too. If you have set tapping or holding anywhere on the card to add an event, the form offers it in every layout. It still opens on **Event**, or right on the to-do if none of your calendars takes new events.
- **Deleting an Event With the Keyboard** - When the card asks whether to delete a one-time event, **Cancel** is now selected first, so pressing Return twice no longer deletes it.
- **What the Card Stores on Each Device** - Your browser now also stores how the cards on a dashboard are set up, so that after a later update a device can keep what you chose on it, such as the view. You won't see it, there is nothing to do, and it never leaves the browser. It holds which calendars and profiles are on a card, but not its titles or what its buttons do.
- **List Names** - In the sidebar and the To-dos view, a list's name beside a picture now lines up with the to-dos below it. It was a little further to the right.

### If You Installed by Hand or Use Card-mod

If neither is you, skip this part.

- **Installed by Hand** - Replace all the card's files, `todos.js` and the language files among them. There is no new file. See [Manual Installation](https://calendar-card-pro.alexpfau.com/guide/installation#manual-installation)
- **Styled With Card-mod** - The line for the current time, `.grid-now-line`, is now drawn as a border, so a `background` you set on it does nothing. To change its color, use [`now_color`](https://calendar-card-pro.alexpfau.com/features/grid-view#coloring-the-now-line).

## 🐛 Bug Fixes

### To-dos

- **Long To-do Titles Didn't Scroll** - With **Scroll Long Titles** on, a long event title stays on one line and scrolls, but a to-do on the same day wrapped onto more lines or was cut off. To-dos on your calendar days now scroll too, in List, in Columns and in the list under the month on a phone. In the panel that **+N more** opens in Month and Grid, they stay on one line and end in "…", as events do there. Nothing changes in the squares of Month, in Grid, in the sidebar or in the To-dos view. (Thanks @adam-kosik, #1766)
- **A To-do Could Be Checked Off by Accident** - On a touchscreen, if you were editing a to-do in its row in the To-dos view and tapped something along the card's left edge, such as the first button at the top, that to-do was checked off, and the button did nothing. Now the button works, and the to-do stays as it was.
- **Typing Could Break an Emoji in a To-do** - In Safari, if you pressed the right half of an emoji in the To-dos view to edit a to-do's title or notes and then typed, the emoji could turn into broken characters. Now the cursor always lands before or after it.
- **Links in a To-do's Notes Did Nothing** - A web address in a to-do's notes, such as a map link, was only text when you opened the to-do. Now you can press it, and it opens in a new tab. Press anywhere beside it to edit the notes. (Thanks @Altmann-ta, #1532)

### Repeating Events

- **Dates Could Disappear From a Series** - In Home Assistant's Local Calendar, saving a change to **This and all future events** could erase dates you wanted to keep. It happened if you had changed the same series from a later date on before, or had edited one of its dates on its own. Now nothing is saved, and the card asks you to choose **Only this event**. In a few rare cases dates can still be lost, such as one you edited on its own more than a year away.
- **Dates Could Double** - If someone changed the later dates of a series elsewhere while you had it open, saving could put those dates in the calendar twice. Now nothing is saved, and the card tells you that the series was changed elsewhere.

### Choosing a Time

- **Minute Steps Did Nothing on Phones & Tablets** - **Minute Steps** sets which minutes you are offered when you add or change an event or a to-do, every fifth unless you choose another. On an iPhone, an iPad, an Android tablet and in Safari on a Mac, every minute was still there, because the card used the device's own time picker. Now it opens one of its own: press the hour, press the minute, then **Done**. Only the minutes you set are offered, and any other you can type. It shows 12 or 24 hours as your card does, an end says how long the event then lasts, and its buttons, like those of the calendar for dates, are the ones you know from the card's other forms. See [Choosing a Time](https://calendar-card-pro.alexpfau.com/features/actions#choosing-a-time)
- **An Event Past Midnight Was Refused** - If an event began at 22:00 and you set its end to 01:00, the card said the times were not valid until you changed the end date as well. Now it ends the next day by itself.

### Grid & To-dos

- **To-dos Went Missing Beside Events** - In Grid, a to-do with a time disappeared as soon as an event was on at the same time. It was only counted in **+1 more** above the hours. Now the two stand side by side, as two events do, or the to-do lies on top of a longer event, a little indented. Two to-dos at the same time stand side by side too, instead of sharing one line such as **Feed the cat · +1 more**. If more is on at once than fits, a narrow **+1** at the edge of the day counts the rest, to-dos before events, and pressing it shows the whole day. See [Overlapping Events](https://calendar-card-pro.alexpfau.com/features/grid-view#overlapping-events).
- **A Dragged Event Could Land at the Wrong Time** - While you dragged an event in Grid, or drew a new one, the hours could move under your finger, and letting go could save a time or day you hadn't chosen. It happened as soon as the event reached a to-do: the to-do went up into **+1 more** above the hours and pushed them down. Now the to-do and the hours stay where they are until the event is saved. It also happened when something new, such as an all-day event, arrived while you were dragging. In that case the event now goes back to where it was, a new one disappears, and nothing is saved. Just drag again. And if you held an event by its lower end and dragged it to the top, it could be saved before the first hour your card shows, where you didn't see it. Part of it now always stays in sight.
- **The Current Time Was Hard to Follow** - On other days, the faint line for the time now disappeared behind events that overlap. On today, it could jump a little up or down at the edge of an event. It is now one unbroken line.
- **Add Looked Ready Before It Was** - If a new to-do still needed a list or a date, **Add** looked ready, but pressing it did nothing. It is now faded until it works.
- **All-Day Events Over the Dates on Older iPads** - On iPadOS 15, in Safari or Chrome, Grid drew its all-day events on top of the dates, and the days could slide out of line with their columns. The all-day events now appear below the dates, in line with their days. On those iPads the dates and all-day events scroll with the hours instead of staying at the top.

### Lists & Low Cards

- **Events Cut Off Beside the Sidebar** - With the to-do sidebar open on a card lower than about 400 pixels, the last events were cut off and you couldn't scroll to them. Now you can scroll both sides to the end.
- **A Card That Kept Loading** - If you had turned on a marker for today, such as a dot, and left `today_indicator_position:` empty in YAML, List only ever said "Loading calendar events…". The empty line now counts as not set.

### The Visual Editor

- **Ready for Home Assistant 2027.1** - In the coming Home Assistant version, the card's own actions, such as **Open Full Size** and **Add Event**, would have lost their names in the dropdowns for taps, and **Who Sees It** would have become a YAML box. Both now work as before.
- **A Preview Could End Up in Your Card** - If your card was inside a stack or grid card, **Quick Setup** and **Split This Calendar** changed it while they were only showing a preview, and **Save** kept that. Now nothing changes until you press **Apply**, or **Split** in Split This Calendar.
- **The Preview Showed Another Layout** - In a stack, the editor said "Preview shows Grid" while the preview still showed, say, Month. It now shows Grid.
- **Conditions That Did Nothing** - If you wrote `visibility` on a calendar inside a profile in YAML, the editor said **Shown under conditions**, though the card ignores it there and shows the calendar. The editor no longer says so, and your browser's console tells you to put the conditions on the profile. See [Who Sees a Profile](https://calendar-card-pro.alexpfau.com/features/people#who-sees-a-profile).
- **Days Squeezed Together While Editing** - While you edited a dashboard, a card too narrow for Columns or Grid drew all its days on top of each other instead of turning into List. It now shows List, as it does when you're not editing.
- **Escape Closed the Whole Editor** - If you pressed Escape to stop **Pick From Preview**, all of Home Assistant's card editor could close. Now only the picking ends.

### Full Size & Visibility

- **Layouts Folded for No Reason** - At full size on an iPhone or iPad, the row of layouts could fold into one button, and stay so until you closed it, though there was room for it. The names in the calendar filter could fold away the same way, and on a narrow phone the month's name could be too long for its row. Each now takes the form that fits.
- **Details of a Hidden Event Stayed Open** - If a profile shows only under conditions, such as at certain times, and they ended while you were reading one of its events, the details stayed open. They now close.

## Related Issues

- [#1516](https://github.com/alexpfau/calendar-card-pro/issues/1516) - Show one to-do list at a time in the sidebar, an idea by @jaburges, answered by the **List Switcher**
- [#1463](https://github.com/alexpfau/calendar-card-pro/issues/1463) - A touch-friendly date picker for wall-mounted dashboards by @gorden-hacks, answered by the card's own calendar
- [#1532](https://github.com/alexpfau/calendar-card-pro/issues/1532) - A to-do from a press in Grid, dragging to-dos to another day in Grid, links in a to-do's notes, and protection from changing all future events by mistake, by @Altmann-ta, answered. The card asks you to choose and then save, where the request suggested holding the button for 3 seconds
- [#1766](https://github.com/alexpfau/calendar-card-pro/issues/1766) - Scroll Long Titles for to-do titles by @adam-kosik, answered for to-dos on calendar days, without a setting of their own
- [#1826](https://github.com/alexpfau/calendar-card-pro/issues/1826) - All-day events over the dates in Grid on iPadOS 15 by @Hirschi181, fixed

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v7.2.0...v7.3.0

---

# Calendar Card Pro v7.2.0

**v7.2 puts everything that belongs to one person in one place.** Calendar Card Pro shows your calendars and to-do lists together on one dashboard card. Now you can put Anna's calendars and her to-do list under her name, in a _profile_: they share one color, one picture and one button that shows or hides them all. To-dos can be assigned to one or several people and given a priority. And on a shared tablet you can look at just one person's things: press the calendar filter, the button with a calendar and a small funnel at the card's top left, then **Only** beside their name.

Also new: the words in an event's title can give it an icon or a color, a tap on a day can open a page with just that day, a new event can go to several calendars at once, a Monday-to-Friday card moves on a week at a time, and the card can show your home's time while you travel.

**Every card you have keeps working, though some will look a little different after the update. Read this before you edit one:** the first change you save in the visual editor stores the whole card in a new format that v7.1.0 can't read. So copy your whole dashboard first, and reload every tablet and phone that shows the card afterward. The steps are under [Updating & Editing a Card](https://calendar-card-pro.alexpfau.com/RELEASE_NOTES#updating-editing-a-card).

New to the card? None of that concerns you. Start with [Your First Card](https://calendar-card-pro.alexpfau.com/guide/usage#your-first-card).

<a href="https://calendar-card-pro.alexpfau.com/features/header-toolbar#showing-one-profile-with-only"><img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_assign_only.webp" alt="A coffee shop's tablet with a row for each of its staff. A to-do is opened and assigned to Kofi and Elif, and their initials appear on it. Then the calendar filter's menu is opened and Only pressed beside Elif's name, which leaves her shifts and the to-do she shares" width="600"></a><br>

A coffee shop's tablet: a to-do is assigned to Kofi and Elif, then **Only**, pressed beside Elif's name, shows just her shifts and that to-do. It stays in the café's row because it is on the café's list.

## 🎉 New Features

### 🪪 Profiles

- **One Name for All of a Person's Calendars & Lists** - Anna's own calendar, her work calendar and her to-do list can now be one profile. A team, a room or the whole family can be one too. In the calendar filter, Anna then has one name to press instead of one per calendar, and if your card has _lanes_, a row or column for each person, she gets one lane. In the visual editor, press **Add** under **Profiles** and type her name: Home Assistant's matching people, calendars and lists come up, one press each. Picking Anna herself brings her picture along. If her calendars are already on the card, don't pick them again, or they are on it twice. Drag them to her under **All Calendars & Lists** instead. The example below does the same in YAML. See [Profiles](https://calendar-card-pro.alexpfau.com/features/people) (Thanks @Dudinger77 and @peterloeffler, #1335, and @mbratukha, #1410)

```yaml
type: custom:calendar-card-pro
config_version: 7 # the format v7.2 writes
profiles:
  - name: Anna
    person: person.anna
    color: '#e91e63'
    calendars:
      - calendar.anna
      - calendar.anna_work
    todo_lists:
      - todo.anna
  - name: Family
    avatar: mdi:home
    calendars:
      - calendar.family
```

- **A Face Before Each Title** - See whose event it is before you read it. Each title starts with its profile's _avatar_, a small round picture, icon, emoji or initials. On a card with lanes, it moves to the head of the lane. If you don't want it for one calendar or list, open that calendar or list in the editor and turn off **Show Avatar**. On a card you already have, initials only appear once you turn that switch on, and a card with a single profile doesn't show them. See [Avatars Before a Title](https://calendar-card-pro.alexpfau.com/features/people#avatars-before-a-title)
- **Show Each Person Their Own** - Under **Who Sees It** on a profile's page, choose which Home Assistant users see it. Everyone else gets the same card without that person's calendars, lists and button. A wall tablet shows whatever the user signed in on it may see. This is for a tidy card, not for secrets: anyone with a Home Assistant login can still open the calendar there. See [Who Sees a Profile](https://calendar-card-pro.alexpfau.com/features/people#who-sees-a-profile)
- **A Shopping List Without a Button** - Give the shopping list a profile of its own, turn off **Show in Calendar Filter** on its page, and it takes up no room in the filter. You still see the list in the to-do sidebar beside the calendar and in the To-dos view, the card's tab for to-dos. While you look at one person with **Only**, it shows just its items assigned to them. See [Leaving a Calendar Out of the Filter](https://calendar-card-pro.alexpfau.com/features/header-toolbar#leaving-a-calendar-out-of-the-filter) (Thanks @gorden-hacks, #1472)
- **One Person's Lists Together** - If Anna has two lists and Ben has one, Anna's two now come under one heading, her name, in the sidebar and the To-dos view, and each to-do says which list it is on. See [A Profile With Several Lists](https://calendar-card-pro.alexpfau.com/features/todos#a-profile-with-several-lists)
- **A Gray Tag as a Label** - Besides the face, a calendar can put a word or icon of its own before its events, its label. If yours is a word such as **Work**, you can now have it as a small gray tag: set **Label Type** to **A Tag** on the calendar's page. See [Choosing How a Label Is Read](https://calendar-card-pro.alexpfau.com/features/core-settings#choosing-how-a-label-is-read)

### ☑️ Assigning To-dos

- **Who Does What** - Tap a to-do and choose one or several people under **Assigned to**, and their faces show on it everywhere on the card. You can also choose them while adding or editing one. The names are your card's profiles, and a profile needs no calendar or list of its own, so everyone at a café can be assigned to-dos from the café's one list. It needs two or more profiles, and a list that lets you write notes on a to-do. A Local To-do list does, Home Assistant's own Shopping List doesn't. See [Assignees & Priority](https://calendar-card-pro.alexpfau.com/features/todos#assignees-priority) (Thanks @tambu50, #1370)
- **Priority** - A to-do can be low, medium or high, shown as `!`, `!!` or `!!!` before its title. It appears together with **Assigned to**. (Thanks @tambu50, #1370)
- **Other Apps Show an Extra Line** - Home Assistant has nowhere to keep either, so the card adds them to the to-do's notes, as a last line that starts with `CCP-META/1:`. The card hides that line, but Home Assistant's own to-do page and other apps show it. If someone deletes it there, the people and the priority are gone.
- **The Only Button** - On a tablet everyone shares, open the calendar filter's menu and press **Only** at the end of Anna's row. You then see her calendars, every to-do assigned to her, and those on her own lists that nobody is assigned to. Everything else is hidden, even a shared family calendar. Press **Only** again, or **Show all**, to see everyone. **Not assigned**, at the end of the menu, shows only the to-dos nobody has yet. If you don't see the button: the card needs calendars, a to-do list and two or more profiles, and **Show Toolbar** and **Calendar Filter** turned on in the editor. See [Showing One Profile With Only](https://calendar-card-pro.alexpfau.com/features/header-toolbar#showing-one-profile-with-only)
- **An Example to Start From** - The [Coffee Shop](https://calendar-card-pro.alexpfau.com/guide/coffee-shop) example puts a small team's shifts, bookings and shared to-dos on one card, with its YAML to copy.

### 🏷️ Labels & Colors by Words

- **An Icon for Swim Practice, a Color for Birthdays** - Tell a calendar a word such as "swim", and each of its events with that word in the title gets the icon, text or color you pick. Until now you had to add the same calendar to the card once per word. On the calendar's page in the editor, press **Add Rule** under **Label & Color by Words**; `|` between words means either one. If several rules fit an event, the first one counts. A rule never hides an event. See [Labels & Colors by Words](https://calendar-card-pro.alexpfau.com/features/filtering#labels-colors-by-words) (Requested by @AlexanderTurnowsky, #104, @matejek, #134, and @countrock, #244, with ideas from the forks by @immortalserg, @LordCoon and @cumechatronics)

```yaml
profiles:
  - name: Family
    calendars:
      - entity: calendar.family
        rules:
          - words: swim
            label: mdi:swim
          - words: birthday
            label: 🎂
            color: '#e91e63'
          - words: garbage|recycling
            label: mdi:trash-can
            color: '#43a047'
```

- **If You Had Added a Calendar Once per Word** - The editor offers to turn those copies into one calendar with rules, as long as every event would look the same afterward.
- **Match Whole Words** - A rule for the word `T` can now catch "T: Dentist" and leave "Tennis" alone: set **Match Words** in the rule to **As Whole Words**. **At the Start** looks only at the start of the title. The words that decide which events a calendar shows have the same setting. See [Matching Whole Words](https://calendar-card-pro.alexpfau.com/features/filtering#matching-whole-words)

### 🕰️ Your Home's Time Zone

- **Your Home's Time, Wherever You Are** - Abroad with your laptop, or with a tablet set to another time zone, you can see and enter every event in your home's time. This is a Home Assistant setting: open your user page, by your name at the bottom of the side menu, press **Localization**, and set **Time zone** to **Use server time zone**, the time zone Home Assistant itself is set to. It then applies on every device you are signed in on with that user. Before Home Assistant 2026.10, **Time zone** is on the user page itself. See [Which Time Zone the Card Uses](https://calendar-card-pro.alexpfau.com/features/start-date-offset#which-time-zone-the-card-uses) (Thanks @Vartkat, #1496)

### 📆 Opening a Day, Paging & Adding Events

- **A Page for the Day You Tap** - In Month you find a day quickly, but its events can be too small to read. You can now set up a page of your dashboard that shows just one day, hour by hour, and a tap on a day in the month opens it there. Home Assistant's back arrow takes you to the month again. See [Starting on the Day in the Page URL](https://calendar-card-pro.alexpfau.com/features/start-date-offset#starting-on-the-day-in-the-page-url) (Thanks @dougtreder, #1453)

  To set it up, copy your dashboard first, as described under [Updating & Editing a Card](https://calendar-card-pro.alexpfau.com/RELEASE_NOTES#updating-editing-a-card). Then:
  1. Add a view to your dashboard. Give it a short **URL**, such as `day`, and turn on **Subview**, so it has a back arrow and no tab of its own. Save it.
  2. Put a Calendar Card Pro with the same calendars on that view. In its editor, press the circle beside **Grid** under **Layouts**. Then open **Grid** → **Which Events** and set **Days To Show** to 1. Last, set **Start Date**, under **Events, Weather & Language**, to **From the Page URL**. Save it.
  3. Go back to your month and edit its card. Under **Taps & Refresh**, set **Day Tap Action** to **Navigate**. As **Navigation path**, type the address of your own dashboard, then the **URL** of the new view, then `?date={date}`. If your dashboard is at `/family-calendar`, that is `/family-calendar/day?date={date}`. Leave `{date}` just like that: the card puts in the day you tap. Save it.

  On a tablet, one tap on a day opens the page. On a phone it takes two: tap the day, and its events appear under the month; then tap the date above them to open the page. In YAML, the two cards look like this:

```yaml
# The card on the page for the day
type: custom:calendar-card-pro
config_version: 7
view: grid
days_to_show: 1
start_date: url
profiles:
  - calendars:
      - calendar.family
```

```yaml
# Added to the card with the month
day_tap_action:
  action: navigate
  navigation_path: /family-calendar/day?date={date}
```

- **Full Size Over the Whole Screen** - Your card can open large over the dashboard, if you turn on its **Open Full Size Button** or set **Tap Action** to **Open Full Size**. It can now cover everything, Home Assistant's sidebar and header too, until you press Close: in the editor, set **Size** under **Full-Size Settings** to **Whole Screen**. In YAML, that is `size: screen` under `overlay`. See [Opening the Card Full Size](https://calendar-card-pro.alexpfau.com/features/actions#opening-the-card-full-size) (Thanks @dougtreder, #1453)
- **Monday to Friday, Week by Week** - On a card that shows Monday to Friday, the next arrow or a swipe now brings the next Monday to Friday, where it used to bring Saturday. Any card does this if its **Start Date** is **Start of Week** and it shows fewer than seven days. On a narrow phone, you see the rest of this week first. See [Paging Through Dates](https://calendar-card-pro.alexpfau.com/features/header-toolbar#paging-through-dates) (Thanks @christoph-ng, #1473)
- **One Event, Several Calendars** - For a parents' evening both parents go to, check both calendars under **Calendar** when you add the event, and each gets a copy. If one calendar won't take it, the others keep theirs, and the form tells you which one to try again. To see one event instead of two, turn on **Filter Duplicates** in the editor, under **Layout Defaults** → **Which Events**; on a card with lanes, it still shows once in each lane. Tap it and you can open each calendar's copy, to change or delete them one by one, where the calendar allows that. See [Adding to Several Calendars](https://calendar-card-pro.alexpfau.com/features/actions#adding-to-several-calendars) (Thanks @yfridelance, #1432)

### ⚙️ The Visual Editor

- **Built Around Profiles** - The editor's first page lists each profile and what it holds. **Add** asks who or what it is for and offers the matching people, calendars and lists from Home Assistant. An administrator can create a new to-do list or calendar in Home Assistant right there. See [Profiles in the editor](https://calendar-card-pro.alexpfau.com/features/editor#profiles)
- **Drag Calendars & Lists Between Profiles** - Under the profiles, **All Calendars & Lists** shows everything on the card, to drag where it belongs. **Move & Copy** there moves several at once or copies settings from one to another, with a preview of the result before you accept it. See [All Calendars & Lists](https://calendar-card-pro.alexpfau.com/features/editor#all-calendars-lists) and [Move & Copy](https://calendar-card-pro.alexpfau.com/features/editor#move-copy)
- **Pick Any Color** - The last circle in a row of colors opens a color picker. See [Colors](https://calendar-card-pro.alexpfau.com/features/editor#colors)

### 🚀 Starting a Card

- **Start From a To-do List** - On a dashboard, choose **Add card** → **By entity** and pick a to-do list, and Calendar Card Pro offers a card with that list, alone or beside your calendars. See [Your First Card](https://calendar-card-pro.alexpfau.com/guide/usage#your-first-card)
- **Lighter Starting Points** - Two of the editor's ready-made starting cards, **Small Card, Big Picture** and **Now & Next**, start with fewer calendars and settings, and Today & Tomorrow is no longer one of them. You'll find it in the documentation's [Family Hub](https://calendar-card-pro.alexpfau.com/guide/family-calendar#today-tomorrow-by-the-hour) example.

### ✨ Smaller Changes

- **Names That Scroll** - If the names in the calendar filter don't all fit, you can now swipe through them. On a narrow card they are still behind the one calendar button. See [Showing & Hiding Calendars](https://calendar-card-pro.alexpfau.com/features/header-toolbar#showing-hiding-calendars)
- **Faces in Search & Event Details** - Search results and an event's details show whose each event is, and who a to-do is assigned to.
- **More Lanes Than Fit** - If a card in List has more lanes than fit, both edges now fade while there is more to swipe to.

## ⚠️ Changes to Existing Cards

### Updating & Editing a Card

1. **Update** as usual, through Home Assistant's Marketplace or HACS, and reload the page. Your cards' settings stay as they are, even where a card looks different.
2. **Copy the whole dashboard**, each one that has the card, before you edit it in the visual editor. This is easiest on a computer: open the dashboard, press the pencil, then ⋮ → **Raw configuration editor**. Select everything, copy it into a note or a file, and close the editor without saving. This copy is your way back.
3. **Edit your card.** Even if you change one small thing, **Save** stores the whole card in the new format. Each calendar becomes a profile and brings along the to-do lists linked to it; a list that isn't linked to a calendar becomes a profile too. You can then drag Anna's calendars together into one profile. If you only came to look, leave with **Cancel**.
4. **Reload every tablet and phone that shows the card** once you have saved it. Until then, a device may still run the old version and show a notice in the card's place that asks you to update, or an error if you came from v7.0.0 or earlier. You don't have to install anything there. Refresh the page, or close the app and open it again. If that doesn't help, clear the cache of the browser or app.

**To go back to v7.1.0**, install it again:

- **Home Assistant 2026.11 or later** (**Settings → About** shows yours): **Settings → Marketplace → Calendar Card Pro → ⋮ → Install another version → v7.1.0**
- **An older Home Assistant:** **HACS → Calendar Card Pro → ⋮ → Redownload → Need a different version? → v7.1.0**

If you saved a card in v7.2, open the Raw configuration editor again, replace everything in it with your copy and press **Save**. That brings back the whole dashboard, so anything you have changed on its other cards since is lost too. Then reload each device. It will have forgotten which calendars you had hidden and which layout you had picked. The people and priorities you set stay in the to-dos' notes as a line of text. See [Upgrading to Profiles in v7.2](https://calendar-card-pro.alexpfau.com/guide/upgrading#upgrading-to-profiles-in-v72)

### What Looks Different After the Update

You'll see these even on a card you never edit, because v7.2 shows each of its calendars as a profile. A card with one calendar and no label looks almost as it did. [Older Configurations](https://calendar-card-pro.alexpfau.com/features/people#older-configurations) has the full list.

- **Calendars Without a Color Get One** - Colors you chose stay. Every calendar without one now gets its own, for its events and its button in the filter. The first of them keeps the card's usual color, unless another calendar already has it. If you don't like one, copy your dashboard as above, then set **Color** on that profile's page, or in YAML `accent_color` on the calendar. If your card uses the colors your calendars have in Home Assistant, it still does.
- **Faces on the Filter's Buttons** - Each name in the filter now has a small round face. It is the picture, icon or emoji you had given the calendar as its label, or else its initials. That picture, icon or emoji is now round before event titles too, and an icon sits on a circle in the calendar's color, whatever **Label Icon Color** you had set. Initials stay on the button; turn on **Show Avatar** for the calendar if you want them before its titles as well. Labels with words in them, or made of several parts, look as they did. If a to-do list linked to the calendar has a different label, both keep theirs, and the button shows initials.
- **To-do Lists in a New Order** - Lists linked to a calendar now come first, in the order of your calendars, and lists linked to none come last. That goes for the filter, the sidebar and the To-dos view.
- **The Calendar Filter** - The menu now has a row for each profile. If a profile has several calendars or lists, its row opens to show them. If your card has the **Only** button, you'll also see the calendar button beside the names, because **Only** is in its menu.
- **Assigned To & Priority Appear** - Many cards now show both on their to-dos without your doing anything. They show up if you have two calendars or more, two separate to-do lists, or a calendar and a separate list. A list is separate if it isn't linked to a calendar. Lists whose to-dos can't have notes, such as Home Assistant's own Shopping List, are left out. Until you make profiles for people, the names to choose from are those of your calendars and separate lists. You can only turn both off in YAML, with `assignees: false` under `todos:`.
- **Lanes Two Calendars Share** - If two calendars shared a lane named Anna, the first one's label used to sit in the heading instead of on its events. Now the heading just says **Anna**, and every event has its calendar's label.

### What Else Changes

- **Event & To-do Details** - The box that opens when you tap an event or a to-do has a new layout, with the title and notes together at the top and a row for everything else. To check off a to-do there, press the ring beside its title.
- **A To-do Added With + Has No Date** - It used to be due today. To-dos you add under Today or Scheduled in the To-dos view, or by tapping a day, still get a date.
- **Overdue & Completed To-dos** - They now look the same in every layout. An overdue to-do has a colored title and no small ⊙ before its time anymore; a completed one is lighter, with a gray face. The ⊙ count beside today's date is still there.
- **"Add Item" Is Now "Add To-do"** - In the To-dos view, this line now comes below a list's open to-dos. Before, it was at the top of the list, or a **+** beside the list's name.
- **Full Size Opens on the Day You Tapped** - If your card already opens large when you tap or hold it, it now opens on the day you pressed instead of the days in view. If its **Start Date** is **Start of Week** and full size shows fewer than seven days, it starts on the first day of that week.
- **Five-Day Cards Move by the Week** - If a card's **Start Date** is **Start of Week** and it shows fewer than seven days, its arrows and swipes now jump to the next week. They used to go through the days in between. A narrow phone still shows you the rest of the week first.
- **Boxes Under the Mouse** - In List and Columns, an event without a background color now lights up in a rounded box when you point at it. Cards with to-dos have done this since v7.1.0.
- **Your Server's Time, if You Chose It** - If your Home Assistant user settings already say **Use server time zone**, the card now goes by it. On a device in another time zone, it used to show the device's time.
- **An Empty Card Tells You What to Do** - A card with no calendar or list says to choose one, where it showed an error in red.

### If You Write YAML or Installed by Hand

If neither is you, skip this part.

- **Installed by Hand** - Replace all the card's files and add the new `zone.js` beside them. It is needed only to show a time zone other than the device's. See [Manual Installation](https://calendar-card-pro.alexpfau.com/guide/installation#manual-installation)
- **Calendars Under `overlay`** - If the card itself shows a calendar, its profile now decides about its lane and its button. So `lane`, `show_in_legend` and `hidden_by_default` under `overlay.entities` are ignored. A `visibility` there still counts, on top of the profile's. A `text_scale` there changes the calendar, but no longer the to-do list linked to it.
- **Named Groups From the v7.1 Betas** - `group:` does nothing, as in v7.1.0, so put a group's calendars under one profile.
- **Priority Alone** - If you want priorities but no names, write `priority: true` under `todos:`. A card with several profiles needs `assignees: false` there as well.

## 🐛 Bug Fixes

### Panels & Loading

- **Details Opened Off Screen on a Zoomed Page** - If you had zoomed in with two fingers, the box for an event or to-do, the menus and search opened outside the part you were looking at. They now open where you can see them.
- **Empty Days Beside "Couldn't Load"** - When your calendars failed to load, the card could draw empty days that looked like a free week. If it has nothing else to show, you now see only the "Couldn't load" message. If only some of your calendars fail, you still see the days with the events that did load, and the message names the ones that are missing. See [When a Calendar Fails to Load](https://calendar-card-pro.alexpfau.com/features/performance#when-a-calendar-fails-to-load)
- **The Refresh Arrow Kept Turning** - On an iPhone, in the Home Assistant app, the arrow on the refresh button sometimes kept turning after the card had loaded, until you pressed it. It could happen in Safari too. The arrow now stops when loading ends.
- **To-dos Vanished When Every Calendar Failed** - To-dos with a date disappeared along with the calendars, although their lists had loaded. You now see the days that have to-dos, along with the "Couldn't load" message.

### Grid, Columns & To-dos

- **Dragging an Event When the Clocks Go Back** - Where the clocks go back at midnight, as in Chile, an event you dropped late that evening in Grid, the hour-by-hour layout, jumped to an earlier time. It now stays where you drop it, as long as it ends before midnight.
- **Outlines Around To-dos in Columns** - With some day spacings or separators written in YAML, a to-do could get two outlines, or its box could cross the separator. Neither happens anymore.
- **To-dos Sat Too High in Safari** - In the To-dos view, a to-do without a date or notes was not in the middle of its row. It is now.

### High Contrast & Screen Readers

- **Lost in Windows' High Contrast** - You couldn't tell which of the filter's buttons were on or which layout was selected, and the colored dots were gone. Each now has a shape or an outline.
- **Overdue Went Unsaid on Read-Only Lists** - On a list you can't change, a screen reader didn't say that a to-do was overdue. It now does.

### The Visual Editor

- **An Unapplied Preview Could Stay in a Stack** - If your calendar card is inside a Home Assistant stack or grid card, the kind that holds several cards, apply or cancel **Quick Setup** or **Split This Calendar** before you leave it. There, the preview is already a change to your card. **Save** keeps it even if you never applied it, and so does **Show code editor** at the bottom of the dialog. The stack's own code button, **{ }**, used to keep it as well, and now takes it back. If your calendar card isn't inside another card, only what you apply is kept, whichever button you press.
- **Labels Were Cut Off in Two Places** - In the editor's **Split This Calendar** and **Stored Settings**, a word used as a calendar's label was cut off on both sides, so "Health" read "ealt". You now see it from its beginning, with "…" at the end only if it is too long to fit. On the card itself, labels were fine.
- **No Forecast With Two Weather Entities** - Where one of them was unavailable, the ready-made starting cards left out the weather forecast. They now use the one that works.

## Related Issues

- [#1410](https://github.com/alexpfau/calendar-card-pro/issues/1410) - One place for a person's calendars, to-do lists, color and assigned to-dos, answered by profiles
- [#1335](https://github.com/alexpfau/calendar-card-pro/issues/1335) - Several calendars on one button in the calendar filter by @Dudinger77, answered by profiles
- [#1370](https://github.com/alexpfau/calendar-card-pro/issues/1370) - Assign to-dos to a person, and show their priority, by @tambu50, answered by **Assigned to**, **Priority** and **Only**
- [#1432](https://github.com/alexpfau/calendar-card-pro/issues/1432) - Add an event to several calendars at once by @yfridelance, answered
- [#1472](https://github.com/alexpfau/calendar-card-pro/issues/1472) - Hide a to-do list from the calendar filter by @gorden-hacks, answered by **Show in Calendar Filter** on its profile
- [#1473](https://github.com/alexpfau/calendar-card-pro/issues/1473) - Page a weekday-only view by whole weeks by @christoph-ng, answered
- [#1453](https://github.com/alexpfau/calendar-card-pro/issues/1453) - Take the start date from the page URL by @dougtreder, answered
- [#1496](https://github.com/alexpfau/calendar-card-pro/issues/1496) - Follow the time zone setting of the Home Assistant profile by @Vartkat, answered
- [#104](https://github.com/alexpfau/calendar-card-pro/issues/104), [#134](https://github.com/alexpfau/calendar-card-pro/issues/134) and [#244](https://github.com/alexpfau/calendar-card-pro/issues/244) - Icons and colors by the words in an event's title by @AlexanderTurnowsky, @matejek and @countrock, answered by rules
- [#1305](https://github.com/alexpfau/calendar-card-pro/issues/1305) - Filter Google events by their color or private flag by @twoodtli-coder, helped along but not answered: you can tell business from private by calendar or by a word in the title, but Home Assistant passes neither the color nor the flag to cards, so it **stays open**

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v7.1.0...v7.2.0

---

# Calendar Card Pro v7.1.0

**v7.1 finishes what v7.0's to-do lists started.** In the To-dos view an open, editable to-do now opens for editing where it is, each list's page can be sorted, the sidebar takes the width you drag it to, and a list with nothing on it can stay out of sight until it has. Around the card, a calendar's colors can follow a template, its label can stay out of a layout that needs the room, a birthday calendar you cannot edit can still give ages, a second calendar's date can sit beside each date, and Grid shows the time in a pill beside its hours.

Every card gets the quieter half with nothing to turn on: events light up in their calendar's color and to-dos in their list's, the popovers' buttons match, a slow calendar is named when the card loads dates it hasn't drawn yet, hover boxes fit the lines around them, and fixes reach right-to-left cards, the keyboard and lanes. The card now speaks Arabic and Basque, and the visual editor Spanish and Basque. No option is renamed and no migration is needed from v7.0.0; what looks or behaves differently on a card you already have is listed under ⚠️ Changes to Existing Cards, and if you ran a v7.1 beta, read its last item, on named groups.

<a href="https://calendar-card-pro.alexpfau.com/features/todos#editing-in-place"><img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_todos_edit_sort.webp" alt="The To-dos view: a press on a to-do's title opens it for editing in place, Sort by orders the list alphabetically, and the list rail is dragged wider. Select it to read about editing to-dos in place in the docs" width="600"></a><br>

## 🎉 New Features

### ☑️ To-dos

- **Edit a To-do Where It Is** - In the To-dos view, a press on an open, editable to-do opens its row for editing, as you add one, with the title, the notes and the date as far as the list can store them; a due date the list can't change stays plain text. A press on the title or the notes puts the cursor where you pressed, and a press on the due line opens its menu. Leaving the row saves, Escape throws the change away, and the row's **ⓘ** opens the details with your change still unsaved, where Save or Cancel decides. Completed to-dos, read-only lists, a locked card and a to-do its list gives no id still open the details, and the sidebar and calendar days are unchanged. See [Editing in Place](https://calendar-card-pro.alexpfau.com/features/todos#editing-in-place)
- **Sort Each List** - A list's page has a **Sort by** button that orders its open to-dos: **Due date**, the order it had, **Alphabetical**, or **Custom order** where the list can be reordered, which lets you drag dated to-dos as well as undated ones and saves that order in Home Assistant. All, Today, the sidebar and Completed keep their order. The card remembers the choice per list on each browser, a choice made full size lasts only until it closes, and `default_sort` under `todos:` sets where every list starts. See [Sorting a List](https://calendar-card-pro.alexpfau.com/features/todos#sorting-a-list)
- **A Sidebar as Wide as You Need** - Drag the edge of the sidebar, or of the To-dos view's list rail, with a mouse, or hold it with a finger and drag, to give long names room, or focus the edge and use the arrow keys. The width stays on that browser and never changes the YAML, and a width set full size lasts only until it closes; a double-click on the edge, Enter, or the toolbar's Reset brings back the default. `sidebar_width` under `todos:` sets a starting width from 180 to 440 px. See [Sidebar Width](https://calendar-card-pro.alexpfau.com/features/todos#sidebar-width)
- **Hide a List While It Has Nothing Open** - `hide_when_empty: true` on a list takes it off the card while it has no open to-dos, so a groceries list takes no room until there is something on it. It stays in the **+** form's list picker, the calendar filter and Completed, so where the toolbar's **+** is available its first to-do can still be added from the card, which a `visibility` condition did not allow. On a card without a toolbar whose only list hides this way, keep the toolbar's **+** on, or nothing on the card can add that first to-do. A list that is loading or failed to load is never treated as empty. In the editor it is **Hide When Empty**, under **Where It Appears** on the list's page. See [Hiding an Empty List](https://calendar-card-pro.alexpfau.com/features/todos#hiding-an-empty-list) (Thanks @micium, #1365)
- **A Compact To-dos View** - A card with lists and no toolbar no longer draws a **+** above All, so a tile of lists has no empty bar at its top, and `all_min_rows` under `todos:` sets the fewest to-dos each list shows under All before **+N more**, from 1 to 10, for a short "next tasks" tile. It is a minimum: a list with one more shows that one rather than **+1 more**, and a card with a height of its own still fills it. See [To-dos Per List in All](https://calendar-card-pro.alexpfau.com/features/todos#to-dos-per-list-in-all) (Thanks @Bastian007, #1352)
- **More in View** - The list cards under All show a to-do's notes in up to two lines, Today's sections sit side by side from about 960 px of room beside the rail rather than 1,150 px, and the sidebar's bottom edge fades while more rows sit below it. See [Notes Under the Title](https://calendar-card-pro.alexpfau.com/features/todos#notes-under-the-title) and [Today in Sections](https://calendar-card-pro.alexpfau.com/features/todos#today-in-sections)
- **An Early To-do Can Take Its Line in Month** - On a full day of the wide Month, an open, timed to-do due before the day's first timed event can now take the first timed line where it fits on one, and the last visible timed event in the day's run of single-line events moves into **+N more**, while multi-day bars stay put, so a 7:00 to-do can show on the day as it does in the Day Panel. See [Bars & Lines](https://calendar-card-pro.alexpfau.com/features/month-view#bars-lines)
- **Each List in Its Own Color** - A list's **ⓘ**, its **+N more** and the date and time pills of its add and edit rows take the list's color rather than Home Assistant's blue, and an overdue date takes the overdue color.

### 🎨 Calendars & Their Labels

- **Calendar Colors That Change With Your Home** - A calendar's `accent_color` and `label_icon_color` take a Home Assistant template, so a bin calendar's icon can turn red on pickup day or a calendar's accent can change after sunset. The colors repaint on their own, without reloading any events, and a linked to-do list follows them unless it sets colors of its own. In the visual editor, paste the template into the color's **Custom** field. See [Dynamic Calendar Colors](https://calendar-card-pro.alexpfau.com/features/title-templates#dynamic-calendar-colors) (Thanks @dhc25, #311)
- **Labels in Some Layouts Only** - `show_labels: false` hides the calendars' and lists' labels beside events and to-dos, on the whole card or in one layout's block, so List can keep each person's face while Month gives its titles the room. The calendar keeps its name in the filter, search and Event Details, and for screen readers. In the editor it is the **Calendar Labels** chip in Visible Event Parts. See [Hiding Calendar Labels](https://calendar-card-pro.alexpfau.com/features/event-content#hiding-calendar-labels) (Thanks @pod-la, #1261)
- **Ages From Birthday Calendars You Cannot Edit** - `show_age` counted an age only from a `YEAR=` marker in the event's description, which a subscribed calendar does not let you add. A calendar's `year_pattern` now reads the birth year in the provider's own format, from the description or, with `year_field: title`, from the title, for subscriptions such as mailbox.org's or Nextcloud's. In the editor it is **Year Pattern** under Ages & Anniversaries on the calendar's page. See [Reading Birth Years From a Read-Only Calendar](https://calendar-card-pro.alexpfau.com/features/event-content#reading-birth-years-from-a-read-only-calendar) (Thanks @magicdude4eva, #1275)

### 🗓️ The Time & the Date

- **Grid Shows What Time It Is** - Grid's now line was a thin line across today. Now a pill beside the hour labels reads the current time, `14:50` or `2:50`, and a line runs from it at that height, faint across every day shown and solid across today, so the time and how far through the day you are read from across the room. The days stay where they were; only where the card's padding is too narrow does the hour column widen for the pill. Grid draws no pill with its hour labels turned off or on an `axis_width` too narrow for it, and nothing at all while today or the current hour is out of view. It takes the green List and Columns write "Now" in, and `now_color`, or `time_grid → now_color` for Grid alone, still sets your own. See [The Now Line](https://calendar-card-pro.alexpfau.com/features/grid-view#the-now-line)
- **A Second Calendar's Date Beside Each Date** - For a household that keeps the Hebrew date for Shabbat and holidays, the Hijri date for Ramadan, or the lunar date for family festivals, `secondary_calendar` draws each date a second time, small and gray: `hebrew`, `islamic-umalqura`, `islamic-civil`, `persian`, `chinese` or `dangi`. List writes it beside the day number, `13 · ג׳` on a Hebrew card, without adding a line, Columns and Grid in each day's header, and a wide Month in each day's corner where it fits; the Day List and the Day Panel give the full date under their title. Your browser writes it in the card's language, and it is the daytime date, so it does not move on at sunset. In the editor it is **Second Calendar**, under Format & Language. See [A Second Calendar](https://calendar-card-pro.alexpfau.com/features/layout-appearance#a-second-calendar) (Thanks @mbrevda, #155)

### 🖱️ Pointing & Pressing

- **Everything Lights Up in Its Own Color** - Under the pointer and a press, an event lights up in its calendar's color and a to-do in its list's, rather than in the card's accent, and so do the calendar filter menu's rows and search results. Overdue counts answer in the overdue color, the card's own controls keep the accent, and a narrow Month's days answer with a faint gray tile. The shading now comes and goes in 15 ms, so a quick sweep no longer leaves rows lit behind the pointer. In the To-dos view, the tile or list you are on is shaded in its own color with its name in bold, rather than framed by a thin line.
- **Dialog Buttons That Match** - The buttons in the event and to-do popovers are now the larger pills the To-dos view's add row uses. Add, Save and a question's answers stay filled, Cancel is its words alone, and Delete, which only asks first, is plain text. The Delete that answers its question, and the confirm of Clear Completed, are a solid red pill with white text.
- **Turn Off the Hover Highlight & the Press Animations** - `hover_highlight: false` and `press_animation: false` turn either off, on every device and in everything the card opens, for a calmer dashboard, or a touch laptop or wall panel where a tap can leave its shading behind. A tap still does everything it did, the keyboard's focus ring always shows, and a hold still shows its circle once it has taken. In the editor they are on **Taps & Refresh** › Taps. See [Hover & Press Feedback](https://calendar-card-pro.alexpfau.com/features/actions#hover-press-feedback) (Thanks @Bossett, #1347)

### 🌍 Languages

- **Arabic** - The card speaks Arabic, right to left, with Arabic relative times and the Arabic comma between a date's parts. The visual editor stays in English for Arabic. (Thanks @moamen-ui, #1343)
- **Basque, & the Editor in Spanish** - The card and its to-do lists speak Basque, the card's 41st language, and the visual editor now speaks Spanish and Basque, 15 languages in all. (Thanks @jokinzengotita, #1374)
- **12-Hour Times in Your Language's Words** - On a 12-hour clock, a language with its own words for AM and PM now writes them, on whichever side of the time they go: `9:05 م` in Arabic, `9:05 em` in Swedish, `du. 9:05` in Hungarian, `ÖS 9:05` in Turkish. Your browser supplies the words, so a browser without them for a language keeps AM and PM. See [Time & Location Information](https://calendar-card-pro.alexpfau.com/features/event-content#time-location-information)

### ✨ Smaller Changes

- **A Card Saved by a Newer Version Says So** - A card whose YAML a later Calendar Card Pro saved in a format this one cannot read now shows a notice to update the card, rather than drawing empty or broken, so going back to v7.1 from a later release says what happened instead of leaving a blank card.

## ⚠️ Changes to Existing Cards

- **A Press on a To-do in the To-dos View Edits It** - A press on an open, editable to-do opened its details; its row's **ⓘ** opens them now. See [Editing in Place](https://calendar-card-pro.alexpfau.com/features/todos#editing-in-place)
- **Hovers & Presses Take Each Thing's Color** - Events take their calendar's color and to-dos their list's, where both took the card's accent, and the popovers' buttons are pills. `hover_highlight: false` turns the shading off. See [Hover & Press Feedback](https://calendar-card-pro.alexpfau.com/features/actions#hover-press-feedback)
- **Grid's Now Line Is a Pill & a Line** - It may widen the hour column where the card's padding is too narrow for the pill. See [The Now Line](https://calendar-card-pro.alexpfau.com/features/grid-view#the-now-line)
- **The To-dos View Shows More** - Notes show on the list cards under All, which `show_notes: false` under `todos:` keeps in the details, and Today's sections sit side by side from about 960 px.
- **No + Above All Without a Toolbar** - On a card with calendars too, that **+** also added events; add them with the toolbar shown, or from a pressed day with `day_tap_action: add-event`. See [The To-dos View](https://calendar-card-pro.alexpfau.com/features/todos#the-to-dos-view)
- **An Early To-do Can Move an Event Into "+N More"** - On a full day of the wide Month, an open, timed to-do due before the first timed event can take its line, and the last visible timed event in the day's run of single-line events then moves into **+N more**.
- **To-dos Due at 23:59:59 Read as Date-Only** - On a list that can store dates without times, a to-do due at exactly 23:59:59 local time now shows its date without a time and sits in Grid's all-day band when there's room.
- **Arabic & Basque Follow Your Profile** - A card that follows a Home Assistant profile set to Arabic or Basque now draws in it, where it drew English, and the editor now opens in Spanish or Basque for those profiles. `language: en` keeps the card in English. See [Language](https://calendar-card-pro.alexpfau.com/features/event-content#language)
- **Your Language's Words for AM & PM** - On a 12-hour clock, Czech, Finnish, Greek, Hungarian, Icelandic, Latvian, Lithuanian, Norwegian Nynorsk, Slovenian, Swedish, Turkish, Ukrainian and Vietnamese now write their own words in place of AM and PM. Grid's hour labels are unchanged.
- **A Card's Tap Can Move to a Control of Its Own** - Where a card's events area scrolls and holds nothing to focus, it now takes a Tab stop, and on such a card with a `tap_action` the tap moves from the whole card to a separate control the card draws for it.
- **Named Groups From the Betas Are Not in v7.1.0** - The v7.1 betas let calendars share a `group:` name and show and hide together in the calendar filter. v7.1.0 leaves that out: a card that sets `group:` still loads, ignores it and shows one row or chip per calendar, and the visual editor keeps the key when it saves. Grouping calendars is planned as part of profiles ([#1410](https://github.com/alexpfau/calendar-card-pro/issues/1410)).

## 🐛 Bug Fixes

### Calendars & Loading

- **A Slow Calendar Left the Card Blank** - When the card loaded dates it had not drawn yet and the calendars that had answered had nothing to show, it waited on the slowest one, which a remote calendar in Home Assistant can take half a minute to answer after idling, and at the 30-second deadline drew only "Couldn't load", though the others had answered. Now, after 2 seconds of such a load, a quiet line names the calendars still loading, such as "Still loading: Ben", and drops each as it answers; while the card already shows events, a refresh shows no line. At the deadline, if a calendar the card shows has answered, its days are drawn beside the notice. See [Loading & Refreshing](https://calendar-card-pro.alexpfau.com/features/performance#loading-refreshing)

### To-dos

- **Date-Only Tasks Hid Behind "+N More" in Grid** - Some integrations, Donetick among them, send a to-do without a time as due at 23:59:59, so Grid counted it under "+N more" even where its all-day band had room. On a list that can store dates, such a to-do now takes its place in the band. (Thanks @Islane84, #1402)
- **A List That Failed to Load Vanished From Today** - When a to-do list could not be loaded, Today left it out without a word, as though it had nothing due. Today now says "Couldn't load" with the list's name, in the sidebar and the To-dos view alike, and the rail leaves that list's count blank rather than showing 0.
- **The ⓘ Hid While Its Details Were Open** - A to-do's **ⓘ** showed only under the pointer, so it vanished as soon as its details opened. It now stays until they close.
- **White, Black & Gray Lists Were Hard to See** - A to-do list in white on a light theme, or in black or navy on a dark one, showed a dot that vanished into the card and a name that could be hard to read. Its dot now has a rim and its name a readable shade, and in high-contrast modes such as Windows' a list's dot no longer disappears.
- **A Full Stop After "Has Passed"** - "9:00 has passed." was the one line on a to-do's row that ended in a full stop. It drops the trailing period, in English and the 20 other languages that wrote one.

### Hover & Press

- **A To-do's Hover Cut Through Its Ring** - On a day with to-dos, a to-do's hover and press wash started through the middle of its check ring, in lanes ending in a pill-shaped cap, and an event's hover began at its accent bar, so a day's hover boxes started at two different edges. On a card whose events are untinted, in List and Columns with or without lanes, a to-do's hover, press and keyboard ring now start before its ring, an event's start at the same edge with its accent bar inside, and every corner is round, where two events touch too. What you can press is unchanged, and Columns lays out exactly as before. A card with tinted events keeps its hovers as they were, and in List a browser without `:has()` keeps an event's hover at its old edge.
- **A Day's Hover Ignored the Lines Around It** - A day you can press, with `day_tap_action`, washed in a hard rectangle the size of its cell: in List with lanes it ran past the lanes' band and started above the first day's events, Columns' and Grid's headers squared it against nothing around them, and Month's Day List washed into the row below. Where List's lanes scroll sideways, it drew nothing at all. It now fits the lines the card already draws, in every layout, and nothing moves for it.
- **Checking Off a To-do Flashed the Whole Line** - In Month and Grid, a press on a to-do's checkbox could shade the whole line, as though it opened the to-do, while the click checked it off. The press now shades the checkbox alone.
- **A Tapped Search Result Stayed Shaded** - On a touch screen, a past result in the search panel could keep its hover shading after a tap.
- **No Hold Circle Over the Full-Size Card** - A hold on the card opened full size took, but the circle that shows it had taken was drawn under the full-size view. And with `accent_color: home-assistant`, a hold's circle had no fill. Both now show.

### Right to Left & Other Scripts

- **A List's Label Moved to the Far End** - On a right-to-left card, a to-do whose title reads left to right drew its list's label at the far end of the title. It now stays at the start, as an event's label does.
- **To-do Times Read Backwards** - On a Hebrew card with a 12-hour clock, a to-do's "9:00 AM" read "AM 9:00", and in the search panel a time after a Hebrew day could read "AM - 11:00 AM 10:00". Both now stay whole, as an event's time does.
- **"+N More" Backwards in the Hebrew Sidebar** - In Hebrew, the "+N more" under a list in the to-do sidebar put the plus sign on the wrong side of the number.
- **Wide Month Labels on the Wrong Side** - On a wide Month, a bar whose title reads the other way from the card, such as a Hebrew title on an English card, could put its calendar's label on the other side from the lines around it. Bars now keep the label at the start, where lines do.
- **A Latin Comma in Japanese, Chinese & Thai To-dos** - A to-do line joined its parts with ", " in every language, as in "期限切れ, 11日(金)". It now uses the language's own separator, as an event's time does: "、" in Japanese, "，" in Chinese, a space in Thai.

### Keyboard

- **Tab Skipped Every Card With To-do Lists** - Unless it had a tap action of its own, a card with to-do lists could not be entered with the Tab key in Chrome, Edge or Safari: its toolbar, its events and its to-dos were all passed over. Tab now reaches each of them.
- **Safari Couldn't Scroll a Card by Keyboard** - In Safari, a List, Columns or Grid card with a fixed or maximum height, whose events open nothing when pressed, could not be reached or scrolled with the keyboard. Its events area now takes a Tab stop when it actually scrolls and holds no control to focus, and the arrow keys and Page Down scroll it.

### Lanes

- **Countdowns Wrapped Into a Block of Their Own** - In List with lanes, a countdown such as "in 2 days" wrapped into a block of its own with no dot. It now follows the time after a dot, as in Columns, with the progress bar on the row.
- **A Gap Under List's Lane Header** - The lines between lanes started exactly at the header's rule, so at some zoom levels, Safari's pinch zoom among them, paper showed between the two. They now meet.

### The Popover & the Editor

- **Quick Setup's Apply Could Keep a Preview** - When an earlier preview was restored while Quick Setup was open, Apply could say the setup was applied while the dashboard kept that preview. Apply now always writes the result.

## Related Issues

- [#1261](https://github.com/alexpfau/calendar-card-pro/issues/1261) - Show or hide calendar labels per layout by @pod-la, answered by `show_labels`
- [#1275](https://github.com/alexpfau/calendar-card-pro/issues/1275) - Birthday ages from read-only calendars by @magicdude4eva, answered by `year_pattern` and `year_field`
- [#311](https://github.com/alexpfau/calendar-card-pro/issues/311) - Template display-time options beyond the card title by @dhc25, partly answered: a calendar's `accent_color` and `label_icon_color` take templates, and other options do not yet, so it **stays open**
- [#1347](https://github.com/alexpfau/calendar-card-pro/issues/1347) - Options to turn off the hover highlight and the press animations by @Bossett, answered by `hover_highlight` and `press_animation`
- [#1352](https://github.com/alexpfau/calendar-card-pro/issues/1352) - A compact To-dos view by @Bastian007, answered by the To-dos view without a **+** above All and `all_min_rows`
- [#155](https://github.com/alexpfau/calendar-card-pro/issues/155) - A secondary non-Gregorian date, such as Hebrew or Islamic, by @mbrevda, answered by `secondary_calendar`
- [#1365](https://github.com/alexpfau/calendar-card-pro/issues/1365) - Hide empty to-do lists from view, but keep them in the **+** form, by @micium, answered by `hide_when_empty`
- [#1402](https://github.com/alexpfau/calendar-card-pro/issues/1402) - All-day to-dos hidden behind "+N more" in Grid view by @Islane84, fixed

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v7.0.0...v7.1.0

---

# Calendar Card Pro v7.0.0

**Your Home Assistant to-do lists now sit on the card beside your calendars.** A shopping list, a chore list or each person's own to-dos used to live on a card of their own, apart from the week they belong to. Now a to-do with a due date appears on its day, a sidebar shows what is due today and every list you choose, and a To-dos layout shows the lists whole. You can add, check off, edit and move to-dos from the card, and a list can take a person's face, color and lane so their to-dos stand beside their events.

None of the to-do work touches a card that has no lists. What every card gets is quieter: a layout or page you turn to slides in from the side you chose, a swipe across the view switcher turns to the next layout, Columns stays Columns on a phone and `cramp` scrolls the days rather than squeezing them, Month's Day Panel stays open while you look at its events, Month's and the event popover's dimmed text reads clearly, focus rings stand out on every surface, and fixes reach the event popover, the visual editor, Grid, lanes, the forecast and the days around a clock change. A major release also changes some things on cards you already have, listed under ⚠️ Changes to Existing Cards. Back up your card's YAML before you upgrade; [Upgrading From v6.2 to v7](https://calendar-card-pro.alexpfau.com/guide/upgrading#upgrading-from-v62-to-v7) lists every change and how to return to v6.2.

<a href="https://calendar-card-pro.alexpfau.com/features/todos"><img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_todos.webp" alt="A family wall card with a lane for each person: a to-do is checked off in the sidebar and shows as done on its day, a new one is added on Thursday, Anna's to-do is dragged into Home's lane, and the card switches to Grid and then to the To-dos view. Select it to read about to-dos in the docs" width="600"></a><br>

## 🎉 New Features

### ☑️ To-do Lists Beside Your Events

Add a list with `todo_lists`, or with **Add To-do List** in the visual editor, and the card shows what is on it in its own color and label. Any to-do list Home Assistant has works, such as a local shopping list or the lists the CalDAV and Google Tasks integrations provide. What you can change on a list depends on its integration, and each list's page in the editor says what yours allows. Lists need Home Assistant 2023.12 to show and 2024.1 to change. See [To-dos](https://calendar-card-pro.alexpfau.com/features/todos) (Thanks @krelltunez, #305)

```yaml
type: custom:calendar-card-pro
entities:
  - calendar.anna
  - calendar.ben
todo_lists:
  - entity: todo.anna
    link_calendar: calendar.anna
  - todo.shopping
```

- **On Your Calendar Days** - A to-do with a due date appears on its day in List, Columns, Grid and Month, and in Month's Day Panel and Day List: a ring you can check off, at its minute in Grid where it has a time. In List and Columns, a day line runs through today so you can see what is still ahead. See [On Calendar Days](https://calendar-card-pro.alexpfau.com/features/todos#on-calendar-days) and [The Day Line](https://calendar-card-pro.alexpfau.com/features/todos#the-day-line)
- **Overdue at a Glance** - A to-do is overdue from the day after it was due, marked with a bullseye, ⊙, while one whose time passed earlier today stays under today, saying **9:00 has passed** or showing a clock. A completed to-do carries a check in its ring. While the lists hold something overdue, today can carry a count of it by its date, such as **⊙ 2**, and a press on the count lists every overdue to-do, oldest first. Under a mouse, every ring you can check off lights up in the card's hover color, and on Month's and Grid's narrow lines a click on the ring checks the to-do off, while a finger opens its details. See [Checking Off & Editing](https://calendar-card-pro.alexpfau.com/features/todos#checking-off-editing)
- **A Sidebar** - The toolbar's ◧ button opens a sidebar beside the calendar on a card from 720 px wide: **Today**, with what is overdue, due today and coming up, or **Lists**, every list in its own block. A swipe across it switches between the two. It fits itself to the room it has, and where a block is cut short, "+N more" opens it whole. Left to open on its own, it does so only where the calendar keeps its days beside it, three in Columns and Grid, so a week of columns on a portrait tablet keeps its days. `todos: sidebar_density` and the text options size it. See [The Sidebar](https://calendar-card-pro.alexpfau.com/features/todos#the-sidebar) and [Density & Text](https://calendar-card-pro.alexpfau.com/features/todos#density-text)
- **A To-dos Layout** - The view switcher gains **To-dos**, a layout of its own: Today in sections, each adding to its part of the day, a long Overdue folded to its first three while something is due today, and every list as a board you can add to from its own row. Scheduled goes day by day through the coming week, then by month and year. Completed shows what you checked off, newest first, by how long ago where the list says when, and by list where none does. A to-do's notes show under its title on Today, Scheduled, Completed and each list's page, unless `todos: show_notes: false`, and the calendar filter is always its button here. See [The To-dos View](https://calendar-card-pro.alexpfau.com/features/todos#the-to-dos-view), [Scheduled & Completed in Sections](https://calendar-card-pro.alexpfau.com/features/todos#scheduled-completed-in-sections) and [Notes Under the Title](https://calendar-card-pro.alexpfau.com/features/todos#notes-under-the-title)
- **Add, Check Off, Edit, Move** - One form adds an event or a to-do. Check a to-do off wherever it appears, open it to change its title, notes and due date, or move it to another list, from its details or by dragging it in the sidebar's Lists mode or the To-dos view. Every write says whether it went through. A list's date menu offers **This Weekend**, the weekend your calendar shades, which follows the country set in Home Assistant, or its language where no country is set. See [Adding Events & To-dos](https://calendar-card-pro.alexpfau.com/features/todos#adding-events-to-dos), [Adding From a List](https://calendar-card-pro.alexpfau.com/features/todos#adding-from-a-list), [Moving a To-do](https://calendar-card-pro.alexpfau.com/features/todos#moving-a-to-do) and [Drag & Drop](https://calendar-card-pro.alexpfau.com/features/todos#drag-drop)
- **A List for Someone, or for Everyone** - `link_calendar` gives a list its calendar's label, color and [lane](https://calendar-card-pro.alexpfau.com/features/lanes#to-do-lists-in-a-lane), so Anna's to-dos stand in Anna's lane beside her events. A household list can have a lane of its own, and a list can show under [visibility conditions](https://calendar-card-pro.alexpfau.com/features/todos#showing-a-list-under-conditions), its own or its calendar's. See [Linking a List to a Calendar](https://calendar-card-pro.alexpfau.com/features/todos#putting-a-list-with-a-calendar)
- **Search & the Filter** - Search finds to-dos as it finds events, and the calendar filter gives each person one chip: a calendar with the lists that belong to it, its ring half filled, ◐, while only part of them shows. See [Searching To-dos](https://calendar-card-pro.alexpfau.com/features/todos#searching-to-dos) and [Hiding Lists With the Filter](https://calendar-card-pro.alexpfau.com/features/todos#hiding-lists-with-the-filter)
- **Locking a Wall Tablet** - `todos: allow_edit: false` and `allow_delete: false` keep a shared screen from changing or deleting a to-do, while checking off and adding still work. See [Locking a Wall Tablet](https://calendar-card-pro.alexpfau.com/features/todos#locking-a-wall-tablet)
- **A Card of Lists Alone** - A card with `todo_lists` and no calendar shows only the lists, for a shopping list on a phone. See [A Card of To-do Lists Alone](https://calendar-card-pro.alexpfau.com/features/todos#a-card-of-to-do-lists-alone)
- **Full Size** - A card opened full size keeps its lists, its sidebar and the To-dos layout, and `overlay: toolbar: todos` can give full size the Sidebar button where the small card has none. See [Opening the Card Full Size](https://calendar-card-pro.alexpfau.com/features/todos#opening-the-card-full-size)
- **In the Visual Editor** - A To-do Lists block under Calendars, a page per list, a To-dos page under Layouts, and the Sidebar button among the toolbar's controls. See [To-do Lists](https://calendar-card-pro.alexpfau.com/features/editor#to-do-lists)
- **It Appears Whole** - A card with lists remembers them between visits, so on a later visit it draws once, with its to-dos, sidebar and toolbar together, rather than growing in steps as they arrive.

### 🎬 Motion That Says Where You Went

Whatever you turn to on the card, the new view arrives from where you pressed. A layout slides in from the side of its button in the view switcher, a page from the side it comes from after the arrows, the date picker or a swipe, and the sidebar's modes and the To-dos view's lists from the side of the tab you chose, or from above or below when you move to another row of the To-dos view's rail. A choice with no side, such as a pick from the collapsed switcher, fades in where it is. Nothing of the old view lingers, and the toolbar's menus grow open. With reduced motion turned on in the device's settings, none of it moves. On a touch screen, a swipe across the view switcher moves to the next or previous layout it offers, To-dos included, even where the layouts fold into one button, and stops at either end. See [Switching Between Layouts](https://calendar-card-pro.alexpfau.com/features/header-toolbar#switching-between-layouts) and [Paging Through Dates](https://calendar-card-pro.alexpfau.com/features/header-toolbar#paging-through-dates)

On a card with date navigation, swiping now reaches the layouts that scroll sideways. Where [List's lanes](https://calendar-card-pro.alexpfau.com/features/lanes#how-narrow-a-lane-may-be) or [crammed days in Columns or Grid](https://calendar-card-pro.alexpfau.com/features/grid-view#fitting-narrow-cards) scroll on a touch screen, a swipe still scrolls to the end, and a new swipe past that end turns the page; a crammed Grid that fits pages either way.

### ⏱️ Minute Steps

The time fields in the event popover and in a to-do's details step by 5 minutes, so the picker offers :00, :05, :10 and so on where the browser follows the step. `minute_step` sets `1`, `5`, `10`, `15` or `30`. Any minute can still be typed, and a time stored off the step is kept as it is. In the editor it is Minute Steps under Taps & Refresh. See [Minute Steps](https://calendar-card-pro.alexpfau.com/features/actions#minute-steps) (Thanks @roessi, #1123)

### 📖 The Example Stories, Reviewed

Every Example Story was reviewed against the to-do lists, and four of them gained lists where they answer the story's own question. The [Family Hub](https://calendar-card-pro.alexpfau.com/guide/family-calendar) puts Anna's and Ben's lists in their lanes and a household list in Home's, opens the sidebar on the wall tablet and offers To-dos in its switcher. [Small Card, Big Picture](https://calendar-card-pro.alexpfau.com/guide/small-card-big-picture) shows the same lists on its three days, with To-dos a tap away and the sidebar beside them full size. [Today & Tomorrow](https://calendar-card-pro.alexpfau.com/guide/today-and-tomorrow) puts each person's to-dos at their time, and [Hallway Agenda](https://calendar-card-pro.alexpfau.com/guide/one-calendar-many-purposes) gains an Errands list for what to take on the way out. Their read-only variations now lock the to-dos too. The new [Chores & Shopping](https://calendar-card-pro.alexpfau.com/guide/chores-and-shopping) story is a card of lists alone, for a kitchen tablet and a phone at the store. Birthdays & Holidays suggests a list for gifts, and Now & Next, Bin Day and House Log stay as they were. See [Example Stories](https://calendar-card-pro.alexpfau.com/reference/examples)

### 🧩 Starting a New Card

- **A Preview With Events** - In the card picker's **By card** tab, the card now previews a three-day list with the toolbar, preferring up to three of your calendars that have something on in those days, rather than one calendar that may be empty.
- **Three Starters by Calendar** - Pick a calendar under **By entity** and the card offers **Simple Agenda**, **Today & Tomorrow** and **Everything**, cards ready for a dashboard, in place of the five variations it offered. Everything starts in Month with every layout, lanes and up to three of your to-do lists. See [Adding the Card to Your Dashboard](https://calendar-card-pro.alexpfau.com/guide/usage#adding-the-card-to-your-dashboard)
- **Try a Layout in the Preview** - The editor preview's view switcher now switches the preview, so you can see the card in another layout without changing the layout it starts in, and the preview falls back to fewer days or a list where the dashboard would.

### ✨ Smaller Changes

- **The Day Panel Stays Open** - In Month, an event's details open above the Day Panel instead of closing it, and **Back** or Escape returns to the day, so you can go through a busy day's events one by one. See [The Day Panel](https://calendar-card-pro.alexpfau.com/features/month-view#the-day-panel)
- **× Closes an Event's Details** - The close button an event's details showed only once Tab reached it is now always in view, as ×, so a tap closes them. It drops unsaved changes, as Escape does. See [Event Details](https://calendar-card-pro.alexpfau.com/features/actions#event-details)
- **Columns Stay Columns on a Phone** - With the toolbar's date navigation, Columns now drops days down to one before it draws a list, so a card with lanes shows today with a row per calendar on a phone, and the arrows page to the days it leaves out. Where a list does stand in for a layout, a view switcher that offers List marks it, so it marks what the card shows. See [Showing Fewer Columns on Narrow Cards](https://calendar-card-pro.alexpfau.com/features/column-view#showing-fewer-columns-on-narrow-cards)
- **Crammed Days Scroll Sideways** - Under `min_days_fallback: cramp`, a Columns or Grid card too narrow for the days it keeps holds each at `min_day_width` and scrolls them sideways, with the hours or each lane's name kept at the start and the dates at the top, where Columns used to narrow until its dates overlapped. Every page you turn to starts at its first day. See [When Even the Fewest Columns Will Not Fit](https://calendar-card-pro.alexpfau.com/features/column-view#when-even-the-fewest-columns-will-not-fit) and [Fitting Narrow Cards](https://calendar-card-pro.alexpfau.com/features/grid-view#fitting-narrow-cards)
- **Faces on Banners & Bars** - Grid's all-day banners and Month's bars lead with their calendar's label, as its other events do, so a trip on Ben's calendar carries his face. A picture is held to the line's height.
- **"+N More" in Grid's All-Day Band** - A day with more all-day events than `allday_band_max_rows` ends its band in "+N more", which counts the banners it has no room for and opens the day's events in a panel, instead of leaving them out unseen. See [All-Day Events](https://calendar-card-pro.alexpfau.com/features/grid-view#all-day-events)
- **Long Titles Wrap in the Popover** - An event's title field grows onto more lines as you type, so a long title stays in sight.
- **The Calendar Filter Shows Colors** - The filter's menu draws each calendar's color in its checkbox, on plain rows, instead of tinting the whole row.
- **One Hover & Press Look** - The card's controls answer the pointer and a press with one step of your theme's accent, and the event popover, details and search follow your theme's primary color instead of a fixed blue.

## ⚡ Performance

- **Only Your Language Loads** - Every one of the card's 39 languages used to load on every dashboard. Each language but English and British English, which are built in, is now a file of its own, and a card fetches only its own. It waits up to a second and a half for it before it first appears, rather than drawing in English first; a file later than that fills in once it arrives. See [Installation](https://calendar-card-pro.alexpfau.com/guide/installation)
- **Dense Grids Lay Out Faster** - Grid decided one short block at a time whether its title fits, laying the card out again for each: 109 times for 100 short blocks in Chromium. It now decides them together, in 10.
- **Calendars Start Loading Together** - Once a browser has seen your Home Assistant accept live updates, a card there asks for all its calendars' live updates at once rather than trying one first, until Home Assistant is updated.

## ⚠️ Changes to Existing Cards

- **A Language File for Manual Installs** - The Marketplace and HACS download the new files for you. If you install by hand and your card or Home Assistant is in a language other than English or British English, copy the card's language file, such as `calendar-card-pro-de.js`, beside `calendar-card-pro.js`, and `todos.js` if the card shows lists. Without the language file the card draws in English. See [Manual Installation](https://calendar-card-pro.alexpfau.com/guide/installation#manual-installation)
- **The First Draw Can Wait a Moment** - A card in a language other than English or British English waits up to a second and a half for its language file before it first draws, rather than drawing in English and then again. On a fast connection nothing shows. See [The First Draw Can Wait a Moment](https://calendar-card-pro.alexpfau.com/guide/upgrading#the-first-draw-can-wait-a-moment)
- **Time Fields Step by 5 Minutes** - Set `minute_step: 1` for the step of one minute the fields had. See [Minute Steps](https://calendar-card-pro.alexpfau.com/features/actions#minute-steps)
- **Labels on Banners & Bars** - A calendar with a label now shows it on Grid's banners and Month's bars, where v6.2 drew the title alone.
- **One Fewer Banner on a Full Grid Band** - Where a day has more all-day events than `allday_band_max_rows`, its last row now holds "+N more". Raise the option to give the banners their row back. See [The All-Day Band Gives Its Last Row to "+N More"](https://calendar-card-pro.alexpfau.com/guide/upgrading#the-all-day-band-gives-its-last-row-to-n-more)
- **Columns Drop to One Day** - With date navigation and no floor of its own, a Columns card on a narrow screen now keeps down to one day where v6.2 drew a list below two. Set `min_days_to_show: 2` in `column:` to keep v6.2's floor. Where a list stands in, a switcher that offers List now marks it. See [Columns Stay Columns on a Phone](https://calendar-card-pro.alexpfau.com/guide/upgrading#columns-stay-columns-on-a-phone)
- **`cramp` Scrolls Instead of Narrowing** - A card with `min_days_fallback: cramp` in `column:` or `time_grid:` now scrolls its days sideways where v6.2 narrowed them to fit, Grid's down to 2rem. In the editor, **Keep the days, scroll sideways** holds v6.2's **Custom**, and **Below That** is gone. See [Columns Stay Columns on a Phone](https://calendar-card-pro.alexpfau.com/guide/upgrading#columns-stay-columns-on-a-phone)
- **Layouts & Pages Slide In** - A layout you switch to, and a page you turn to with the arrows or the date picker, now slides in, where v6.2 slid only after a swipe. With reduced motion on, nothing moves. See [Layouts Slide In](https://calendar-card-pro.alexpfau.com/guide/upgrading#layouts-slide-in)
- **Details Open Beside the Whole Row** - In Columns, the wide Month's lines and the Day List, an event's details open beside its row rather than beside the end of its words.
- **A Tap Between Day List Rows Does Nothing** - In the narrow Month, a tap between or under the events of the Day List ran `day_tap_action`, often opening a new event. Where that action is set, it now runs only from the day's name, or from a day with no events. See [A Press in the Narrow Month's Day List Is Stricter](https://calendar-card-pro.alexpfau.com/guide/upgrading#a-press-in-the-narrow-months-day-list-is-stricter)
- **Countdowns Move Whole in Columns** - A countdown under the time moves to the next line as one phrase, where it fits on a line, rather than breaking inside it.
- **The Popover Takes Your Theme's Color** - The event popover, its details and search use your theme's primary color for their buttons and rings, where they used a fixed blue.

## 🐛 Bug Fixes

### Calendars & Refreshing

- **A Calendar Without Live Updates Stopped Refreshing** - Beside calendars that update live, one that does not went unrefreshed for as long as the others kept sending updates.
- **A Calendar Shown Under Conditions Stayed Hidden After a Reconnect** - Where a calendar's `visibility` needs Home Assistant to judge it, a connection lost while the card first asked left the calendar hidden. The card now asks again once it reconnects.
- **A Page Error From the Forecast** - With a weather entity set, a dashboard now and then raised an unhandled "Subscription not found" error as it loaded. (Thanks @JoeKarlsson, #1246)
- **Old Cached Events Stayed in the Browser** - Cached events from an older version of the card stayed in the browser's storage indefinitely, and others until an event was next saved. A card now sweeps out entries a day old or broken once per page load.
- **Clocks Changing at Midnight** - Where they do, as in the Azores and Chile, a view starting on the spring-forward day took in an hour of the next day, a Grid drop on that shorter day could run into the next (it is now refused), and an overnight event starting in the repeated last hour could end its first day before it started. In any zone, an event in the autumn's repeated hour could move when switched to all-day and back.

### Event Popover

- **Save Waited for a Typed Date or Time in Safari** - Save appeared only once you left the field. It now appears as soon as the field holds a whole value.
- **A Typed Year Landed in the 1900s** - In Chrome and Edge, typing a year into an event's date could save 1927 for 2027, a repeating event's "last Friday" could become "day 31" as you typed its start, and a time the spring clock change skips jumped mid-typing. Each now waits for the value you finish with.
- **Moving an Event's Date Changed Its Length** - Editing a timed event's start date across a daylight-saving change moved its end by an hour. It now keeps its clock times.
- **A Second Add After a Dropped Connection** - A connection lost during Add left Add on offer, though the event may already have been saved. The popover now offers Close and refreshes, so you can check before adding it again.
- **The Map Kept the Old Place** - Changing an event's location kept the old place's map in view.
- **Faint Labels, Prompts & Focus Rings** - The popover's labels and empty-field prompts, and the search field's prompt, read at about 2.5:1 on a light theme, and its focus rings were a half-strength fixed blue. Text now reads at 4.5:1 or better, and rings take a color mixed for contrast from your theme.
- **Details Pointed at a Hidden Row** - With `card_height` or `card_max_height`, an event partly under the pinned day headers or partly scrolled away opened its details beside the hidden part rather than what you can see.

### Keyboard & Focus

- **Focus Fell Out of the Toolbar** - In Safari, closing the date picker by pressing the month again left the keyboard's focus on the page. And when the filter's chips folded into its button or back as the card resized, a focused chip lost focus, and so could Add or your own button beside it, or the ⋮ menu as a wider card unfolded it.
- **Focus Rings Were Hard to See** - The keyboard's focus ring took an accent color on events, days and "+N more", and your theme's primary color on the toolbar, and on a light theme both read under 3:1 against most of what they sit on. Every ring now takes one color, the accent mixed into your theme's text color, which reads at 3:1 or better.

### Month View

- **Neighboring Months Were Hard to Read** - Dates from the months around this one, today among them, and the times of past events were dimmed as far as 1.5:1. At the default colors they now read clearly.
- **A Toolbar With Only Full Size Cramped the Month** - Month sized itself as if that toolbar were not there.
- **The Keyboard in the Day Panel & Day List** - On a card whose events do nothing when pressed, the keyboard could not scroll a long Day Panel. And with `day_tap_action`, the day's name over the narrow Month's Day List sat against its own focus ring.
- **The Day Panel Listed a Duplicate Twice** - With `lanes: true` and `filter_duplicates`, Month's Day List and Day Panel merged duplicates per lane, though they draw no lanes, and could list an event twice.
- **The First of the Month Read Backwards** - Where the card's language runs the other way from the dashboard, such as an English card on a Hebrew dashboard, the wide Month drew the first of a month as `1Dec` rather than `Dec 1`. It now keeps the card language's order.

### Grid View

- **A Large Time Crowded the Title** - With a large `time_font_size`, a block's title sat closer to its time than the time's own lines did to each other.
- **A New Event Flickered Away** - An event just added or dragged could vanish for a moment where its calendar was slow to answer. It now stays until the calendar has.
- **Screen Readers Read a Hidden End Time** - With `show_end_time: false`, a screen reader still announced the end time of an event running past midnight.

### Lanes

- **List's Lane Header Stuttered on iOS** - In the Home Assistant app on iPhone and iPad, the row naming List's lanes jittered while the lanes scrolled sideways. It now stays still.
- **Columns' Lane Header Came Apart While Scrolling** - In Columns with lanes on a card with a height of its own, the gray behind the dates turned white once the days scrolled, and the corner and week numbers scrolled away, so a lane's name could stand beside the header with its events hidden under it. The whole band now stays at the top.
- **A New Page Opened on the Last Lanes** - Where List's lanes scroll sideways, a page turned with the arrows, the date picker or Home opened as far along as the last page had been scrolled, its first lanes hidden. Every page now opens at the first lane.
- **The Day Header's Rule Sat Under the Last Lane** - In Columns with `lanes: true`, the `day_header_separator_width` line ran under the last lane, not the header.
- **The Keyboard Could Not Reach Scrolling Lanes in Safari** - Where List's lanes scroll sideways, the events area took no Tab stop in Safari, so the keyboard could not scroll to the lanes past the edge. It now does.

### Visual Editor

- **An Unapplied Preview Was Saved** - Switching to the code editor during a Quick Setup or Split This Calendar preview put the preview into the YAML, and Save stored it. Only Apply or Split writes now, except in a stack or grid card's editor.
- **A Change Made Elsewhere Moved an Open Page** - When the YAML changed outside the visual editor, such as in another tab or by Home Assistant's Undo, an open calendar page, toolbar button row or Stored Settings edit could save onto another calendar or button. Such a change now closes them, and leaves open settings alone where the calendars did not change.
- **Quick Setup Unchecked a Calendar You Chose** - Where the calendar you had put on a new card was also the first one Home Assistant lists, Quick Setup took it for Home Assistant's own pick and started with it unchecked.
- **Quick Setup Dropped Keyboard Focus** - Quick Setup's **Cancel**, or an **Apply** that changed nothing, left focus nowhere, so a keyboard user started over from the top of the dialog. Focus now returns to Quick Setup's button.
- **Faint Links & Buttons** - Reset, Back, Add Calendar and other words in the theme's primary color read at about 3:1 or less on a light theme, and now at 4.5:1 or better on the default themes.
- **Said Twice, Shown Wrong** - The word lists' help and Weather Entity's name showed twice, Full-Size Settings listed a height under `overlay:` as used though full size ignores it, and on a touch screen a control stayed highlighted after a tap.

## Related Issues

- [#305](https://github.com/alexpfau/calendar-card-pro/issues/305) - Show to-do list items alongside calendar events by @krelltunez, answered by `todo_lists`, on calendar days, in the sidebar and in the To-dos layout
- [#1123](https://github.com/alexpfau/calendar-card-pro/issues/1123) - A configurable minute step for the popover's time fields by @roessi, answered by `minute_step`
- [#1246](https://github.com/alexpfau/calendar-card-pro/issues/1246) - An unhandled "Subscription not found" rejection when a forecast subscription is released by @JoeKarlsson, fixed

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v6.2.0...v7.0.0

---

# Calendar Card Pro v6.2.0

**Each calendar can now keep a place of its own: a column per person in List, a row per person in Columns, a slice of every day in Grid.** On a family card everyone's plans used to be mixed together, so following one person through the week meant reading every event. With lanes, Anna's events stay in Anna's lane on every day, even on the days she has nothing on. A calendar can also start hidden in the calendar filter, countdowns can be set for one calendar, and an event under way can say how long it has left.

All of it is yours to turn on but two things, listed under ⚠️ Changes to Existing Cards: with `allday_badge: title`, a calendar's label now sits inside the all-day pill, and a calendar's `color` now reaches Grid's banners and the wide Month's bars. The fixes reach every card with nothing to turn on: Grid shows a location wherever it fits, panels over the full-size card scroll again, a phone answers a press once and its search reads clearly, a forecast missing after a restart arrives, and countdowns read correctly in seven more languages.

## 🎉 New Features

### 🏊 A Lane for Each Calendar

<a href="https://calendar-card-pro.alexpfau.com/features/lanes"><img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_lanes_layouts.webp" alt="The Family Hub's week on a wall tablet switching between List, with a column per person beside the dates under Anna's, Ben's and Leo's faces and a Home column, and Columns, with a row per person across the days, each person's events in their own color. Select it to read about lanes in the docs" width="600"></a><br>

A family card mixed everyone's events together, and in Grid a calendar's events moved sideways from day to day with whatever else was on. `lanes: true` gives each calendar a fixed place on every day, in the order of `entities`: a column beside the dates in List, under a header showing each calendar's label, such as a person's picture; a row across the days in Columns; and a slice of every day's hours in Grid. A calendar keeps its lane on the days it has nothing on, so nothing moves, and a calendar hidden in the calendar filter takes its lane with it. Month draws no lanes. List and Columns draw them in browsers with CSS subgrid, from Chrome 117 and Safari 16, and an older browser draws those layouts without lanes. See [Calendar Lanes](https://calendar-card-pro.alexpfau.com/features/lanes) (Thanks @YvesZH, #203, @haraldkjellevik, #201, and @pjagielski0, #869)

- **One Lane for Several Calendars** - Entries with the same `lane`, such as `lane: Home`, share one, so a person with a work and a private calendar gets one lane, and the household's own calendars another. See [One Lane for Several Calendars](https://calendar-card-pro.alexpfau.com/features/lanes#one-lane-for-several-calendars)
- **Lanes Where They Help** - `lanes` set in a layout's block applies to that layout alone, so a wall card can draw lanes in List and Columns and keep Grid as it was. See [Lanes in Some Layouts Only](https://calendar-card-pro.alexpfau.com/features/lanes#lanes-in-some-layouts-only)
- **One Ruled Sheet** - List and Columns draw their lanes as one sheet: a light band holds the lanes' pictures and names in List and the days' dates in Columns, a light line runs between two lanes the whole way through, and a quiet rule parts the days. `lane_separator_width` and `lane_separator_color` set the line between lanes, `0px` removing it; `day_separator_width: 0px` removes the day rule, and any other width draws your own. In a lane, an event's forecast takes a line of its own under the time, so its title keeps the lane's width. See [Lines Between Lanes](https://calendar-card-pro.alexpfau.com/features/lanes#lines-between-lanes)
- **Narrow Cards** - `min_lane_width`, 112px in List and 40px in Grid, is how narrow a lane may get before the card does something about it; Grid's `min_days_fallback: cramp` keeps its days instead and lets each lane narrow to `2rem`. Where List's lanes no longer fit, `lanes_fallback: scroll`, the default, scrolls them sideways under the dates, and `lanes_fallback: list` draws the plain list instead, as a phone may want. A Grid block too narrow for its title shows its calendar's label alone, so a face still says whose it is. See [How Narrow a Lane May Be](https://calendar-card-pro.alexpfau.com/features/lanes#how-narrow-a-lane-may-be)
- **Adding in a Lane** - With `day_tap_action: add-event`, a tap in a lane starts the new event on that lane's first calendar that is shown and takes new events. A lane with none starts it on the calendar any other tap would, from elsewhere on the card, and the popover names it before you save. See [Adding & Moving Events](https://calendar-card-pro.alexpfau.com/features/lanes#adding-moving-events)
- **In the Visual Editor** - Calendar Lanes is under Calendars Side by Side on each layout's Event Appearance page, Minimum Lane Width and When Lanes Don't Fit under Narrow Cards and Lane Rule Width and Lane Rule Color under Between Lanes on its Size & Spacing page, and a calendar's Lane on the calendar's own page

### 💤 A Calendar That Starts Hidden

A calendar whose events drive automations, such as a sprinkler schedule, fills the card with entries nobody needs every day, yet it is the card you reach for when the schedule needs a change. `hidden_by_default: true` on a calendar starts it hidden in the calendar filter on every device that has not chosen otherwise. Its chip, or its row in the menu, shows it, and the device remembers that, as it remembers any other choice in the filter; a change to the card's configuration, or the reset button, hides it again. It needs the filter to list the calendar. In the visual editor it is Hidden by Default on a calendar's page, under Name & Look. See [Starting a Calendar Hidden](https://calendar-card-pro.alexpfau.com/features/header-toolbar#starting-a-calendar-hidden) (Thanks @martinsheldon, #1009)

### ⏳ Countdowns for One Calendar & Time Left

- **Countdowns for One Calendar** - Countdowns were set for the whole card, so a card counting down to bin days counted down to every appointment too. A calendar can now set `show_countdown`, `countdown_max_days`, `show_countdown_allday`, `countdown_exact_days` and `show_time_left` for its own events, over its layout's and the card's. In the visual editor they are under Visible Event Parts on the calendar's page. See [Countdowns for One Calendar](https://calendar-card-pro.alexpfau.com/features/event-content#countdowns-for-one-calendar) (Thanks @mbrevda, #156)
- **Time Left on a Running Event** - The progress bar shows how far an event has come but not how long it has to go. `show_time_left: true` says so, such as "47 min left", in the place a countdown takes, which an event under way never uses, so with countdowns on as well an event reads "in 2 hours", then "47 min left". In List it ends the time row, with the progress bar beside it; in Columns and Grid it follows the time. It speaks all 39 of the card's languages, and in the visual editor it is the Time Left part on the Event Appearance page. See [Time Left on a Running Event](https://calendar-card-pro.alexpfau.com/features/event-content#time-left-on-a-running-event) (Thanks @martinsheldon, #164)

### 🏷️ A Calendar's Label Inside the All-Day Pill

An icon beside a pill reads as a mark of its own, apart from the event it belongs to. With `allday_badge: title`, a calendar's whole label now sits inside the pill, ahead of the title and in the order it is written, the way calendar apps draw all-day events: an icon in a circle at the pill's start, black or white against the circle so it reads in every pill style and color; a picture, a face included, cropped to the same circle at the pill's height; an emoji as the pill's first character; and words a step bolder than the title, so "Leo:" reads as a name rather than as the title's first word. A private event's lock follows the label inside. List and Columns draw this pill; every other row keeps its label before the title. See [A Calendar's Label Inside the Pill](https://calendar-card-pro.alexpfau.com/features/event-content#a-calendars-label-inside-the-pill)

### 📖 The Example Stories, Reviewed

Every Example Story was reviewed against the card's whole feature set. The Family Hub's wall tablet draws a lane per person in List and Columns, with a Home lane for the household's own calendars, while a phone keeps the plain list. Now & Next shows time left and a color per person, Small Card, Big Picture opens Month on the four weeks from this one, Today & Tomorrow gains a tablet variation with a slice per person, House Log one that keeps each job's last time, and Bin Day looks six weeks ahead, so a monthly pickup still shows once today's is gone. Family Agenda is now Hallway Agenda. In Quick Setup, the Family Hub starts with lanes in List and Columns, and Small Card and Now & Next with their new settings. See [Example Stories](https://calendar-card-pro.alexpfau.com/reference/examples)

## ⚠️ Changes to Existing Cards

- **A Calendar's Label Moves Inside the All-Day Pill** - With `allday_badge: title`, a calendar's label was drawn before the pill and now sits inside it, so `label_icon_color` and `label_image_size` no longer reach a label there. A label beside a timed event, or with the pill at `off` or `time`, draws as before. See [A Calendar's Label Inside the Pill](https://calendar-card-pro.alexpfau.com/features/event-content#a-calendars-label-inside-the-pill)
- **A Calendar's Text Color Reaches Banners & Bars** - A calendar's `color` set its events' titles in rows, Grid's blocks and Month's lines, but not in Grid's banners or the wide Month's bars, so one calendar's events read in two colors depending on how long they ran. Those titles now take it too, mixed toward your theme's text color so they stay readable on the bar's tint. A calendar without `color` draws as before. See [Entity Configuration](https://calendar-card-pro.alexpfau.com/features/core-settings#available-options-for-entity-configuration-objects)

## 🐛 Bug Fixes

### Grid View

- **A Block Hid a Location It Had Room For** - A block showed its location, description and forecast only from 72px tall, so a 90-minute event hid a location it had room for and a 105-minute one showed it. Each row now shows wherever it fits: a location or description longer than the room left shows as many lines as fit, ending in "…", rather than nothing, and a forecast shows where it fits whole and is left out where it does not. (Thanks @the0duke0, #1084)
- **A One-Hour Event on the Hour Lost Its Time** - At an `hour_height` of 35px or 36px, as the Family Hub uses, a one-hour event that started on the hour showed its title alone, while one starting at a quarter past also showed its time. Both now show it.
- **A Title Sat Against the Row Below It** - A scrolling title beside a label, or a title cut at its last whole line, sat as close to its time as one line of the time sits to the next, so the two rows read as one. It now keeps a small gap below it when there is room.
- **A Forecast Broke Its Words in a Narrow Block** - An event's forecast in a narrow block broke mid-word, "Par / tly / clo / udy". A word that does not fit is now left out whole, the condition first, so the block keeps its temperature.
- **A Calendar's Name Broke Mid-Word in a Narrow Block** - A text label wider than its block broke inside a word, "Davi / d", or with `scroll_long_titles` in German "Da- / vid". A label now wraps only between words and cuts a word too wide for its line, "Da…", and a scrolling title it leaves no room for scrolls on a line of its own below it rather than not at all.

### Month View

- **The Coming Weeks Hid Where a Month Begins on a Phone** - With `month: start: week`, the narrow month named only its first day's month, so four weeks from November 30 read "November 2026" with December 1 drawn as a plain 1. A 1st now carries its month's short name over its number, as the wide month writes "1 Dec".
- **Bars Read Bolder Than the Lines Beside Them** - The wide Month drew its bars a step heavier than its event lines. Both now share one weight.
- **A Title Running Against a Right-to-Left Dashboard Lost Its Start** - On a Hebrew or Arabic dashboard, an English title cut short in the wide Month's lines and bars, or in Grid's all-day banners, lost its first letters, "…rterly report". It is now cut at its end, where it reads, except on bars with continuation marks, including across Month's week rows, which keep the old cut.

### List & Columns

- **Text Ran to the Edge of a Tinted Event** - With `event_background_opacity` set, a title ran to the tint's far edge while its start kept 12px clear, and a scrolling title ran 2px past its card. Both ends now keep the same room, and a tinted day's first and last accent bars are round at their outer ends, as every other bar is.
- **An Emoji Wrapped Onto a Line Alone** - "Birthday party for Ben 🎉" could leave the 🎉 alone on the next line. An emoji now stays with the word before it.

### The Event Popover

- **Typing With an Input Method Saved the Event Early** - In Safari, the Return that confirms a word typed in Japanese, Chinese or any other input method saved the event from its title field, or picked a search result. It now only confirms the word.
- **A Press Was Lost After Tab Showed Close** - Once the keyboard had revealed the popover's Close, a mouse press on another control moved it before the press ended, so Delete or Save needed a second press. The first now counts.
- **Escape Twice During a Save Left the Page Stuck** - A second Escape while an event was saving closed the popover around the save, and the dashboard stopped scrolling until a reload. The popover now stays open until the save is done.
- **The Keyboard Lost Its Place in the Time Editor** - Opening and closing an event's time editor, or a save that failed, dropped the keyboard's focus to the page. It now moves into the time editor, back to the time, and after a failed save to the control that started it.

### Phones, Search & Full Size

- **Panels Over the Full-Size Card Didn't Scroll** - With the card open full size, a Day Panel, search, an event's details or Home Assistant's own more-info dialog opened over it could not be scrolled by wheel, finger or keys. They scroll again.
- **Two Answers to One Press** - On a phone, a press in the Day Panel, an event's details, search, full size or the visual editor showed the browser's gray square highlight over the control's own rounded wash. Each control now answers with its own wash alone, and those that had none, such as Month's "+N more", gain one.
- **Search Was Hard to Read, and ✕ Closed It** - The dates and month names in search results were faint, and ✕ closed the whole search when you meant to correct a word. Results now read clearly, ✕ clears the field and leaves you typing, and Close stands beside it. Escape still closes.
- **Search Climbed Over the Toolbar With the Keyboard Up** - On a touch screen wide enough for search to open under its magnifier, such as a tablet, the panel moved up to make room above the on-screen keyboard until it covered the card's toolbar, pointing at the app's top bar. It now stays under its magnifier while there is room for a result. Bottom sheets are unchanged.
- **A Sheet's Handle Did Nothing** - On a phone, the handle at the top of the Day Panel, search and an event's details now closes it when you drag it down.
- **A Swipe Ended in a Flash** - A swipe to a page that loaded at once finished its slide, then dimmed the days to half for a moment before they snapped back. The days now arrive as they are.

### Calendars & Weather

- **Two Cards With Start Dates in Capitals Shared Their Events** - Two cards on the same calendars with `start_date` written in capitals, such as `Today+7` and `Today+14`, were cached as one, so a card could draw events loaded for the other's dates. Each now keeps its own.
- **A Forecast Missing After a Restart Stayed Missing** - A weather forecast Home Assistant could not give yet, as just after a restart, was never asked for again, so a wall tablet showed no forecast until it was reloaded. The card now asks again for about half an hour.
- **A Filled Pill Went Blank on a See-Through Card** - In Chrome before 125 and Safari before 18, a filled all-day pill on a card with a transparent background drew its title, and the all-day badge on its time row, in no color at all. Both now read as they do on an opaque card.

### Countdowns

- **Countdowns Read Wrongly in Seven Languages** - Countdowns, and the time since a past event, were worded wrongly in Croatian ("za 21 dana"), Lithuanian ("už 2 dienas" for "po 2 dienų") and Chinese ("2 天内", within two days, for "2天后"), and some counts took the wrong form in Icelandic, Latvian, Romanian and Serbian ("eftir 11 dag", "pēc 21 dienām"). Your browser now words them in those languages, wherever it can write the language, so they read "za 21 dan", "po 2 dienų" and "2天后". Every other language reads as before.

### Event Limits

- **A Calendar Listed Twice Lost Its Rows After an Edit** - Where a calendar is listed more than once, each entry with its own `compact_events_to_show`, an unrelated edit, such as a new title, made every entry of that calendar share one limit. Each entry now keeps its own.

### Visual Editor

- **Quick Setup Gave Editing Back** - Applying a starting point dropped `allow_event_edit: false` and `allow_event_delete: false`, so a shared screen locked against changes could edit and delete again. They now stay as the card had them, and the review before Apply also names Grid's hours and the layout full size opens in.
- **Settings Misfiled, Dropped or Left Blank** - In Stored Settings, Change Here did nothing for a setting the starting layout lacks, such as Countdown on a card starting in Month, and the lines under `overlay:` were filed as the card's own rather than under Full Size. Split's Review on a Month card left out events outside Grid's hours, Split's By Words offered a Match Against that the calendar's Hide Events Containing decided anyway, and five settings, such as Progress Bar Width, folded to an empty value. Each now says and does what the card does, and Visible Event Parts names the calendars that set a part for themselves, under Set on Calendars.
- **Back From the Code Editor** - Returning from the code editor to the visual one left it half awake: a card from before v5 pasted there was not upgraded, the narrow layout stopped following the dialog's width, and the preview showed the layout the card opens in rather than the one being edited. Each now happens as you come back.

## Related Issues

- [#203](https://github.com/alexpfau/calendar-card-pro/issues/203) - A column per person, laying calendars side by side, by @YvesZH, answered by `lanes` in List, with a row per person in Columns and a slice per person in Grid
- [#201](https://github.com/alexpfau/calendar-card-pro/issues/201) - A family week view with a row per calendar by @haraldkjellevik, answered by `lanes` in Columns
- [#869](https://github.com/alexpfau/calendar-card-pro/issues/869) - Keep each calendar in place in grid view by @pjagielski0, answered by `lanes` in Grid
- [#1009](https://github.com/alexpfau/calendar-card-pro/issues/1009) - Calendars hidden by default by @martinsheldon, answered by `hidden_by_default`
- [#156](https://github.com/alexpfau/calendar-card-pro/issues/156) - Show the countdown only inside a horizon by @mbrevda, which v5.3 answered with `countdown_max_days`. @mbrevda asked there for countdowns per calendar, which a calendar's own countdown options answer
- [#164](https://github.com/alexpfau/calendar-card-pro/issues/164) - Show the time remaining on an event in progress by @martinsheldon, answered by `show_time_left`
- [#1084](https://github.com/alexpfau/calendar-card-pro/issues/1084) - A Grid block's location not shown with room to spare by @the0duke0, fixed for location, description and forecast
- [#131](https://github.com/alexpfau/calendar-card-pro/issues/131) - An hour-by-hour view with free time by @sundar2012, which Grid view answered in v5.0. Its third point, a column for each calendar or for each filter of one, is answered by `lanes` in Grid, with `lane` on several entries of one calendar

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v6.1.1...v6.2.0

---

# Calendar Card Pro v6.1.1

**A tap that opens the card full size now opens only the card, and Add and Save in the event popover answer the first press.** Both fixes reach cards you already have, with nothing to turn on: the first on any touch screen showing a card whose `tap_action` or `hold_action` opens it full size, the second for anyone who adds or changes events from the card.

## 🐛 Bug Fixes

### Taps & the Event Popover

- **A Tap That Opened the Card Full Size Also Opened an Event** - On a touch screen, a tap or a hold on a card whose `tap_action` or `hold_action` opens it full size could also open the details of whichever event the full-size card drew under the lifting finger. It now opens the card full size and nothing else, and a tap inside full size still opens an event.
- **Add and Save Lost the First Press** - After typing in an event's Description, or changing its Location, the first press on Add or Save in the event popover did nothing, with a mouse, a trackpad or a finger, and a second press was needed; the same press could also miss the time above, or Cancel and Delete. The field shrank back as it lost focus and moved what was under the press before it ended. A field now keeps its shape until the press is over, so the first press counts. (Thanks @JRK0469, #1023)

## Related Issues

- [#1023](https://github.com/alexpfau/calendar-card-pro/issues/1023) - The event popover's first press on Add or Save lost after editing the description by @JRK0469, fixed for every field that changes its height as it loses focus

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v6.1.0...v6.1.1

---

# Calendar Card Pro v6.1.0

**A small card can now open itself full size, and Month can show the coming weeks instead of a calendar month.** A list on a wall tablet opens onto the whole week in Grid with one tap, Month a press away, and closes back to where it was. A month on a household tablet no longer spends half its days on weeks already gone. A list card can fold to a height of its own, a face can be drawn larger and joined by an icon, List can give an event's forecast a line of its own, a tap on a day can run your own script for that day, and a theme can color the date.

Most of it is yours to turn on. Two things change on cards you already have, listed under ⚠️ Changes to Existing Cards: a `day_tap_action` written with one of Home Assistant's own actions now runs it, and a theme or card-mod rule that sets the date's colors now reaches the date.

## 🎉 New Features

### 🖥️ The Card, Full Size

A small card often has a larger form worth opening, such as a list on a tablet whose week someone wants to see at a glance, and that used to mean a second card configured to match. `tap_action` or `hold_action` set to `{ action: overlay }`, or the toolbar's new Open Full Size button, `toolbar: { overlay: true }`, now opens the same card full size over the dashboard: in Grid on seven days, with the toolbar's date navigation and a switcher offering every layout, so Month is one press away. It opens on the dates the card shows, with the calendars its filter hides still hidden, and every option comes along but the card's height, day count and compact limits. A tap on an event opens it there and a tap on a free day or hour adds an event, even where the card's `event_tap_action` or `day_tap_action` leaves the tap to the card's own, as a card does whose every tap opens it full size. A `day_tap_action` running one of Home Assistant's own actions runs there instead. Close, Back, Escape or a tap outside it closes it, and nothing chosen inside is kept. On a phone it takes the whole screen, Grid draws as many of the seven days as fit and pages by those, and a narrow month lists the whole day under its weeks. The `overlay:` block sets anything it should open with differently, such as `view: month`. See [Opening the Card Full Size](https://calendar-card-pro.alexpfau.com/features/actions#opening-the-card-full-size), and the new Example Story [Small Card, Big Picture](https://calendar-card-pro.alexpfau.com/guide/small-card-big-picture) for a card built around it

- **Full-Size Settings in the Editor** - A Full Size section on the editor's overview opens Full-Size Settings: the layout and the days the card opens with, then its toolbar as Card & Header draws the card's own, with Show Toolbar, Add Event, View Switcher and the layouts it offers, Calendar Filter as a menu or chips, Reset, Refresh, Search, Date Navigation and Arrow & Chip Size. Each says whether it is the full-size default, set for full size or the card's own, so a small card with a lean toolbar can open onto one with search, the calendar filter and adding events, and its own toolbar stays as it is. Below them is whatever else `overlay:` holds, each with Remove. While the page is open, the preview shows the card as full size opens it, as wide as the dialog. The toolbar's button is Open Full Size among its controls. See [Full-Size Settings](https://calendar-card-pro.alexpfau.com/features/editor#full-size-settings)

### ⏩ Month Shows the Coming Weeks

A month on a household tablet spends half of it showing weeks already gone. `month: { start: week }` starts Month on the current week instead of the week of the 1st, or on the week holding `start_date` where one is set, Tomorrow and Start of Week aside, and `weeks` sets how many weeks it shows, 1 to 6. Fewer weeks are taller in the wide month, so each of four holds more events than each of six, and in the narrow month they leave the Day List more room. The arrows, a swipe, and Page Up and Page Down move a whole page, no day is dimmed as another month's, and the heading names the month of the first day shown. In the visual editor they are First Week and Weeks Shown, under Date Range on Month's Which Events. See [The Coming Weeks](https://calendar-card-pro.alexpfau.com/features/month-view#the-coming-weeks) (Thanks @1Cedric1, #239)

### 📏 A Height for a Compact List

A list card that folds to a few events kept one height in both states, so a fixed `card_height` held the folded card at the expanded height. `compact_card_height` and `compact_card_max_height` in `list:` size the whole card while it is compact, so it can sit at a fixed size above other cards and fill the screen once `expand` opens it. Unset, each follows `card_height` and `card_max_height`, and a compact height on its own is enough for `expand` to fold the card, without an event or day limit. In the visual editor they are Compact Height and Compact Maximum Height, under Compact Mode on List's Size & Spacing. See [Compact & Expanded Heights](https://calendar-card-pro.alexpfau.com/features/list-view#compact-expanded-heights) (Thanks @rpring01, #182)

### 🏷️ Larger Pictures & Labels of Several Parts

A face at the size of the text is small on a wall tablet, and a calendar had room for one label.

- **Sizing a Picture** - `label_image_size` on a calendar draws its picture label larger, such as `2em`, in List, Columns, Grid's timed blocks and Month's Day List and Day Panel. A title that wraps keeps its later lines clear of the picture, and with `time_position: title` the time stays level with the title. In the visual editor it is Image Size, below the label. See [Sizing a Picture Label](https://calendar-card-pro.alexpfau.com/features/core-settings#sizing-a-picture-label) (Thanks @jose1711, #321)
- **Several Parts** - `label` also takes a list, such as `[person.anna, mdi:soccer]`, drawn in order before the title, so a calendar listed twice can show a person's face with an icon that says what kind of event it is. In the visual editor, Label Type offers Several Parts, a line per part. See [Combining a Picture, an Icon & Text](https://calendar-card-pro.alexpfau.com/features/core-settings#combining-a-picture-an-icon-text) (Thanks @jose1711, #322)

### 🌦️ An Event's Forecast on Its Own Line in List

List puts an event's forecast at the end of its title's line, where a larger forecast crowds a long title. `own_line: true` under `weather → event` in `list:` gives it the line under the time instead, as Columns and Grid draw it, where `show_conditions` writes the condition out in words and `max_lines` limits how many lines they take. In the visual editor it is On a Line of Its Own, on List's Weather page. See [Weather In The List Layout](https://calendar-card-pro.alexpfau.com/features/weather#weather-in-the-list-layout) (Thanks @kahancock, #242)

### 👆 A Tap on a Day Runs Your Own Action

`day_tap_action` could add an event and nothing else. It now also takes Home Assistant's own actions, such as `perform-action` or `navigate`, so a tap on a day on a wall-mounted month can run your own script or open your own popup for that day. `{date}` in the action is the day you tapped, and `{start}`, `{end}` and `{all_day}` the span Add Event would open there, which in Grid's time area is the quarter hour you tapped. It runs from every place Add Event does, the keyboard included. In the visual editor, Day Tap Action is now Home Assistant's own action picker, with Add Event first. See [Running Another Action From a Day](https://calendar-card-pro.alexpfau.com/features/actions#running-another-action-from-a-day) (Thanks @Fjellrevenn, #981)

### 🎨 Date Colors From Your Theme

`--calendar-card-color-weekday`, `--calendar-card-color-day` and `--calendar-card-color-month` can now be set by a theme, for every card that leaves `weekday_color`, `day_color` and `month_color` unset. A card's own option still wins, and so do a weekend's and today's colors. A card-mod rule on the date's parts, or on an event's title, now needs `!important` only where the card still writes that value on the part itself, such as today's color or a calendar's own. See [Date Colors From Your Theme](https://calendar-card-pro.alexpfau.com/features/theming#date-colors-from-your-theme)

## ⚠️ Changes to Existing Cards

- **A Day Runs the Action Written for It** - A `day_tap_action` holding one of Home Assistant's own actions, such as `navigate`, was read as `none`, so a tap on a day ran the card's `tap_action`. It now runs the action written there, with the day filled in. Delete the line, or set it to `none`, to keep a card as it was. See [Running Another Action From a Day](https://calendar-card-pro.alexpfau.com/features/actions#running-another-action-from-a-day)
- **A Theme's Date Colors Now Reach the Date** - The date's weekday, day and month were colored on the parts themselves, so `calendar-card-color-weekday`, `calendar-card-color-day` and `calendar-card-color-month` set by a theme, or a card-mod rule on the parts without `!important`, did nothing there. A theme or rule written for them before now colors the date; the card's own options still win. See [Date Colors From Your Theme](https://calendar-card-pro.alexpfau.com/features/theming#date-colors-from-your-theme)

## 🐛 Bug Fixes

### Touch Screens

- **A Press on the Toolbar Flashed the Whole Card** - On a card whose `tap_action` runs something, a tap on any toolbar control on a touch screen washed the whole card gray for a moment, as though the card itself had been tapped, and so did a tap in the calendar filter's menu, on a day in the narrow Month or on "+N more". It was the browser's own tap highlight, which settled on the whole card because everything on it shows a pointer; the card's tap and its ripple never ran. The card now takes no highlight, so a control answers a press by itself, and a tap on the card shows its ripple without the gray under it, as with a mouse.
- **The Card Stayed Tinted After a Swipe** - On a card whose `tap_action` or `hold_action` runs something, a swipe with a finger or a pen back to days the card had already shown left the whole card tinted in its ripple color, as though it were still pressed, until the next touch on the card ended. The swipe drew those days at once, taking away the day the press began on before the browser could tell the ripple the press was over. The card now tells the ripple itself whenever the browser's word does not reach it, so a swipe leaves the card as it found it, and a tap still ripples.

## Related Issues

- [#239](https://github.com/alexpfau/calendar-card-pro/issues/239) - A month grid view by @chtardif, which v6.0 answered with `view: month`. @1Cedric1 asked there for the coming weeks instead of a calendar month, which `month: { start: week }` answers
- [#1002](https://github.com/alexpfau/calendar-card-pro/issues/1002) - A rolling six-week month by @emptymouse, answered by `month: { start: week }`, whose `weeks` defaults to six
- [#182](https://github.com/alexpfau/calendar-card-pro/issues/182) - Set the card's height in its compact and expanded states by @rpring01, answered by `compact_card_height` and `compact_card_max_height`
- [#321](https://github.com/alexpfau/calendar-card-pro/issues/321) - Control the size of a label image by @jose1711, answered by `label_image_size`
- [#322](https://github.com/alexpfau/calendar-card-pro/issues/322) - Combine an image, an icon and text as labels on one event by @jose1711, answered by `label` as a list
- [#981](https://github.com/alexpfau/calendar-card-pro/issues/981) - Let `day_tap_action` run any Home Assistant action, with the tapped date as `{date}`, by @Fjellrevenn
- [#242](https://github.com/alexpfau/calendar-card-pro/issues/242) - Give the weather badge its own line, with a color icon set, by @kahancock. List can now give an event's forecast a line of its own with `own_line`; the day's forecast beside the date and a colored icon set did not ship, so it **stays open**

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v6.0.0...v6.1.0

---

# Calendar Card Pro v6.0.0

**v6.0 brings Month view, a rebuilt visual editor and private calendars.** `view: month` lays the card out as a wall calendar, six weeks at a glance with every event on its day, and on a phone draws a narrow month with the chosen day's events listed underneath. The visual editor now opens on an overview of the card, gives each layout pages of its own and says in words what every setting is set to, with search across all of them, Undo and Redo, and Pick From Preview, which opens a setting when you point at the part of the card it changes. And `private: true` keeps a calendar's events on a shared screen without what they say.

Weather is now set per layout from one entity, one card height holds in every layout, headers stay put while the events scroll, a calendar can keep only the events that start at certain hours, an event several calendars share can list every location, and the card speaks Japanese. A major release also changes some things on cards you already have, listed after the new features. The one that matters most on a shared screen is that a tap on an event now opens it, in every layout, and the popover it opens shows a location or description the calendar hides in its rows. `private: true` keeps what a calendar's events say off the card, and `event_tap_action: { action: none }` keeps a card as it was. Back up your dashboard YAML before you upgrade; [Upgrading & Going Back](https://calendar-card-pro.alexpfau.com/guide/upgrading) lists every change and how to return to v5.3.

<a href="https://calendar-card-pro.alexpfau.com/features/month-view"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_month_wide_dark.png"><img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_month_wide.png" alt="A wide Month card for October 2026 with the calendars of Anna, Ben and Leo, the family and the trash pickup: six weeks, a vacation, a business trip and a weekend at the lake as bars across their days, the rest as lines with their start time, +3 more where a day is full, and the 21st filled as today. Select it to read about Month view in the docs" width="600"></picture></a><br>

## 🎉 New Features

### 📅 Month View

A household that reads its calendar a month at a time can now do it on the card. `view: month` draws six whole weeks, a row each, the way a wall calendar does: a timed event is a line on its day with its start time, and an all-day or multi-day event is a bar across the days it covers, as is a timed one lasting a full day or longer, such as an on-call week. A day holding more than fits ends in "+2 more", which opens the whole day in a panel beside it. Today sits on its date tile, the days of the months around are dimmed but keep their events, and the 1st of each month carries its name. See [Month View](https://calendar-card-pro.alexpfau.com/features/month-view) (Thanks @chtardif, #239)

<a href="https://calendar-card-pro.alexpfau.com/features/month-view#the-narrow-month"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_month_narrow_dark.png"><img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_month_narrow.png" alt="A narrow Month card on a phone: six weeks with a small capsule of colored segments under each day, one for each calendar's events, today highlighted, and Wednesday's six events listed beneath the weeks. Select it to read about the narrow month in the docs" width="300"></picture></a><br>

- **On a Phone** - Where a day is too narrow for titles, the month draws its narrow form: a small capsule under each day with a segment per event in its calendar's color, growing up to six segments and then narrowing them, so a busy day reads as busy at a glance, and the events of the day you tap listed under the weeks, as many as fit, then "+N more". `month → min_day_width` decides where it switches. See [The Narrow Month](https://calendar-card-pro.alexpfau.com/features/month-view#the-narrow-month)
- **Paging by Month** - With the toolbar's date navigation, the arrows, a swipe, and Page Up and Page Down on the keyboard move a whole month, the date picker jumps to the month of a date, and the home button returns to the month the card opens on: today's, unless `start_date` names another, so `start_date: 2027-01-15` opens January 2027. See [Paging Through Months](https://calendar-card-pro.alexpfau.com/features/month-view#paging-through-months)
- **Switching Keeps Your Place** - Switching layouts carries the date in view, in every layout. Into Month, the month holding the other layout's first day opens with that day selected; out of it, List, Columns and Grid start on the day selected, else on today where the month shows it. From home, each layout opens on its own home. See [Switching Between Layouts](https://calendar-card-pro.alexpfau.com/features/header-toolbar#switching-between-layouts)
- **One Height Whatever the Month** - A busy month is as tall as a quiet one. On a Sections dashboard it fills its rows, ten unless you choose others, or twelve with the toolbar; anywhere else the card is `632px` tall, or `760px` with the toolbar, and `card_height` in `month:` sets another. See [How Tall the Month Is](https://calendar-card-pro.alexpfau.com/features/month-view#how-tall-the-month-is)
- **The Rest of the Card Comes Along** - Week numbers, the weekend and today shaded with `weekend_background_color` and `today_background_color` in `month:`, text sizes of its own, the forecast beside the events in a day's list, search that pages to the month of an event, and a keyboard path through it: the month is one Tab stop, the arrow keys move between days, and Enter opens a day

### ✏️ A Rebuilt Visual Editor

The editor used to be nine collapsible panels, with switches that narrowed them. It now opens on an overview of the card, gives every setting a page where it lives, and says in words what each one is set to and where that value comes from, so an option set for one layout reads differently from one the layout inherits. See [Visual Configuration Editor](https://calendar-card-pro.alexpfau.com/features/editor)

<a href="https://calendar-card-pro.alexpfau.com/features/editor#the-overview"><img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_editor_v6.png" alt="The visual editor in dark mode beside a live preview of a Family card: a search field with Undo, Redo and Pick From Preview, the four calendars with their colors and faces, Whole Card's three pages, and Layouts with List selected over Columns, Grid and Month, then Layout Defaults" width="600"></a>

- **An Overview, Then Pages** - Calendars, then Whole Card for what every layout shares (Card & Header; Events, Weather & Language; Taps & Refresh), then a row for each layout and Layout Defaults, then More. The circle on a layout's row chooses the layout the card opens with, the rest of the row opens that layout's pages, and the preview shows the layout you are editing. Back goes up one level and lands on the row you left. See [The Overview](https://calendar-card-pro.alexpfau.com/features/editor#the-overview)
- **Every Setting in Words** - Each page lists every setting that applies, one row each with its value and where it comes from, as in Event Font Size, From Layout Defaults. Press a row for Home Assistant's control and its Reset; a setting that waits on another one says what it waits for. A calendar's page shows the options its card's layouts apply, marking one only some layouts read, as in Only in Grid. See [Every Setting on Its Page](https://calendar-card-pro.alexpfau.com/features/editor#every-setting-on-its-page)
- **Search That Reaches Everything** - Search finds every setting, including folded ones, ones waiting on another setting and ones only another layout offers, and forgives a typo or two. It lists the results with each one's value; a result opens its setting where it lives, and Edit Here turns the results into live controls. See [Search](https://calendar-card-pro.alexpfau.com/features/editor#search)
- **Pick From Preview** - Point at a part of the card in the preview, a day header, an event's time, a calendar chip or Grid's hour labels, and the setting that changes it opens. See [Pick From Preview](https://calendar-card-pro.alexpfau.com/features/editor#pick-from-preview)
- **Undo & Redo** - Every change the editor makes can be taken back, a reset, a removed calendar and Quick Setup's Apply included, from the buttons or with Ctrl+Z (⌘Z on a Mac), and each step restores the card exactly as it was. See [Undo & Redo](https://calendar-card-pro.alexpfau.com/features/editor#undo-redo)
- **Stored Settings** - Under More, a list of every value the card stores, in words and grouped by where it lives, each with Change Here, Open in its page, and Reset. See [Stored Settings](https://calendar-card-pro.alexpfau.com/features/editor#stored-settings)
- **Calendars in One List** - The calendar picker and its panels became one list with a page per entry. Copy and Paste Settings, Duplicate and Remove are in each row's actions, and Split This Calendar turns one entry into two, each with its own color and label, such as its all-day events apart from its timed ones, in one step. See [Calendars](https://calendar-card-pro.alexpfau.com/features/editor#calendars)
- **Fitting Narrow Cards** - Columns and Grid each take one When Too Narrow choice under Narrow Cards, Month says at which widths it draws its wide and narrow forms, and At Common Card Widths shows what each layout the card can show draws on a phone, in a Sections column, on a tablet and on a desktop. See [Narrow Cards](https://calendar-card-pro.alexpfau.com/features/editor#narrow-cards)
- **Japanese, and Lighter to Load** - The editor is in 13 languages, now with Japanese, and Korean complete, and every translation was reviewed again before release, twice in each language. `editor.js` carries English alone and loads one other language as it opens, so the rebuilt editor downloads smaller than v5.3's: about 156 KB compressed against 182 KB, plus up to 15 KB for a language. See [Editor Languages](https://calendar-card-pro.alexpfau.com/features/editor#editor-languages)

### 🔒 Private Calendars

A hallway tablet can say Ben is busy on Thursday afternoon without saying with what. `private: true` on a calendar keeps when its events are and whose they are, and nothing they say: each title reads Private behind a lock in every layout and in the popover, and the location and description are left out. Search finds the events only as Private, an event action gets Private in place of their fields, and the card cannot change or delete them, while adding an event to the calendar still works. A private copy of an event never merges with a shared one under `filter_duplicates`, and a `replace_with` without a pattern shows a word of your own, such as Busy, in place of Private. In the visual editor it is Private, under Who Sees It on the calendar's page. It decides what this card shows; Home Assistant's own calendar still shows the events in full. See [Keeping a Calendar Private](https://calendar-card-pro.alexpfau.com/features/core-settings#keeping-a-calendar-private)

### 🌦️ Weather Per Layout

A list can show the forecast beside each event while a grid shows it on its days and a month goes without. Name the entity once with `weather_entity`, and give each layout that should show the forecast a `weather:` of its own inside `list:`, `column:`, `time_grid:` or `month:`, with the same `position`, `date` and `event` options as before. A layout without one shows no weather, and Month shows it beside the events in its day lists. A card written with one top-level `weather:` keeps working as it always has. See [Weather Per Layout](https://calendar-card-pro.alexpfau.com/features/weather#weather-per-layout)

### 📏 One Height in Every Layout

A card that switches layouts used to change height with them. `card_height` now sets the height of the whole card, its title and toolbar included, and `card_max_height` caps it, letting List, Columns and Grid grow with their events up to it; set at the top level, they hold in every layout, and set in a layout's block, they hold in that layout alone. Each layout fills the height its own way: List scrolls within it, Columns leave room under their days, Grid fits its hours to it, and Month shares it among its weeks. `height` and `max_height` still size the events area under the header. In the visual editor it is Card Height on a layout's Size & Spacing. See [Card Dimensions & Scrolling](https://calendar-card-pro.alexpfau.com/features/layout-appearance#card-dimensions-scrolling) (Thanks @rpring01, #182)

### 📌 Headers Stay While Events Scroll

On a card with less room than its events need, only the events scroll now. Grid keeps its day headers at the top while its hours scroll, and its all-day band with them while the two take up to two thirds of the space; Columns keep their day headers, and the wide month its weekday names. A card that never scrolls is drawn as before. See [Card Dimensions & Scrolling](https://calendar-card-pro.alexpfau.com/features/layout-appearance#card-dimensions-scrolling)

### 🔘 The View Switcher Folds on a Narrow Card

On a phone with several toolbar controls, the toolbar's top row used to wrap its last buttons onto a second line. Once the row has no room left, the view switcher now folds into one button showing the current layout's pictogram, which opens a menu of the layouts, so the row stays on one line. See [Switching Between Layouts](https://calendar-card-pro.alexpfau.com/features/header-toolbar#switching-between-layouts)

### 🕓 Events That Start at Certain Hours

On a shared calendar with a dozen events a day, only the ones after work may matter to you. `starts_after` and `starts_before` on a calendar keep only its timed events that start within those hours, such as `starts_after: '16:00'`; with `starts_before` earlier than `starts_after`, the hours run past midnight, so `'22:00'` to `'06:00'` keeps the night's events. Each event is judged once, by when it starts, all-day events always show, and the hours apply in every layout and to search. See [Showing Events That Start at Certain Hours](https://calendar-card-pro.alexpfau.com/features/filtering#showing-events-that-start-at-certain-hours) (Thanks @polklabs, #346)

### 📍 One Shared Event, Every Location

A meeting Anna and Ben join from their own rooms is one event on two calendars, and `filter_duplicates: ignore_location` drew it once, at the first calendar's room. `filter_duplicates: merge_locations` draws it once as well, at every copy's location in `entities` order, such as "Room A · Room B", and its popover lists every location and every calendar it came from. Each location is shown as its own calendar shows it, so one with `show_location: false` adds nothing to the row, and a location two copies share is listed once. Search keeps one row for such an event, finds it by any of its locations and names every calendar it came from. See [Filtering Duplicate Events](https://calendar-card-pro.alexpfau.com/features/filtering#filtering-duplicate-events) (Thanks @sim-san, who proposed it in #926 and contributed it in #927)

### 🏷️ The Month's Name on Its Rule

A list that leaves the month out of every date with `show_month: false` no longer leaves you guessing which month follows a month rule. `month_separator_label: true` in `list:` writes the month's short name, such as "Dec 2026", at the start of each rule, in the card's language, with `month_separator_label_color` and `month_separator_label_font_size` to style it. The list's first month gets a label at the top as well, unless the toolbar's month heading right above already names it. It needs a rule to sit on, so set `month_separator_width` too. See [Naming the Month on Its Rule](https://calendar-card-pro.alexpfau.com/features/layout-appearance#naming-the-month-on-its-rule) (Thanks @Erwin-M90, #899)

### 👆 Larger Arrows & Chips for Touch Screens

On a wall tablet the toolbar's small buttons are hard to hit with a finger. `toolbar: { size: large }` draws the arrows, the home button and the calendar chips nearly as large as the buttons in the top row, spaced as those are. On a narrower card the larger chips fold into the filter's button sooner. See [Larger Arrows & Chips](https://calendar-card-pro.alexpfau.com/features/header-toolbar#larger-arrows-chips) (Thanks @fugazzy, #870)

### 🇯🇵 Japanese

The card now speaks Japanese, its 39th language, and the visual editor its 13th, with 12-hour times written as Japanese writes them, such as 午前11:00. See [Language](https://calendar-card-pro.alexpfau.com/features/event-content#language) (Thanks @vinjex, #898)

## ⚠️ Changes to Existing Cards

### Privacy

- **The Event Details Show What a Calendar Hides** - `show_location: false` and `show_description: false` on a calendar, Never Show in the visual editor, used to keep that field out of the event popover as well as the rows. They now hide it in the rows only: the popover shows the whole event, and search finds an event by them too. With the change below, a tap on any event now opens it, and where its location is a place the card can find on a map, opening it sends that name from your browser to Open-Meteo's geocoding service. For a calendar whose events must stay private on a shared screen, set [`private: true`](https://calendar-card-pro.alexpfau.com/features/core-settings#keeping-a-calendar-private) on it instead: the card shows Private in place of each event's title, location and description, in the rows and the popover alike, and sends nothing. The first time the visual editor opens a card from before v6, it names each calendar that hides one of these fields and offers Make It Private. See [Hidden Fields Now Show in the Event Details](https://calendar-card-pro.alexpfau.com/guide/upgrading#hidden-fields-now-show-in-the-event-details)

### Tapping an Event

- **A Tap on an Event Opens It** - `event_tap_action` now defaults to `details`, so a tap on an event, or Enter on one, opens it in the card's popover in every layout, where before a tap on an event was a tap on the card. On a card that leaves the option unset, which includes one where Nothing was picked in the visual editor, since the editor did not store that choice: a tap on an event no longer runs `tap_action`, such as `expand` or `navigate`, which still runs from the title and the space around the events; Enter on an event no longer runs `event_hold_action`, though a hold still does; `open_links` no longer draws links in event rows, since the popover has them; and in grid view an event on a calendar that allows changes can be dragged to another time, is saved where it is let go, and a notification then offers Undo for a few seconds. The popover offers Edit and Delete wherever the calendar allows them; `allow_event_edit: false` and `allow_event_delete: false` together keep it read-only. To keep a card as it was, add `event_tap_action: { action: none }`, or set Event Tap Action to Nothing on the editor's Taps & Refresh page. See [Tapping an Event](https://calendar-card-pro.alexpfau.com/features/actions#tapping-an-event)
- **Only Save Keeps a Change** - Closing the event popover with Back, a press outside it or its Close button used to save what you had changed, and add a new event that had a title. Now only Save, Add or Return in the title writes anything, and every other way out throws the change away, as Cancel does. See [Saving & Discarding](https://calendar-card-pro.alexpfau.com/features/actions#saving-discarding)

### Layouts & Heights

- **Columns Give Way a Day at a Time** - With the toolbar's date navigation, a column card too narrow for all its days used to turn into a list as soon as one day did not fit, since `min_days_to_show` defaulted to the number of days shown. It now drops one column at a time, always keeping today, down to two, and turns into a list only below that; the arrows and a swipe page to the days dropped. A card without date navigation keeps every day or draws a list, as before. A `min_days_to_show` you set is kept, and setting it in `column:` to your number of days brings back the old behavior. See [Showing Fewer Columns on Narrow Cards](https://calendar-card-pro.alexpfau.com/features/column-view#showing-fewer-columns-on-narrow-cards)
- **The View Switcher Offers Month, and Dims Nothing** - A card showing the toolbar's view switcher now offers Month beside List, Columns and Grid, and loads six weeks of events so it is ready to switch. `toolbar: { view_switcher_layouts: [list, column, grid] }` offers the three it offered before and keeps the card's load to its own days. A layout too wide for the card is no longer dimmed: every layout stays pressable at any width, and while a narrow card draws List in place of Columns or Grid, the switcher keeps the layout you picked marked and draws it once there is room. See [Switching Between Layouts](https://calendar-card-pro.alexpfau.com/features/header-toolbar#switching-between-layouts)
- **Grid Stops Squeezing at 24 px an Hour** - Under a short fixed `height`, grid view used to squeeze its hours without limit, until events were clipped. An hour now stays at least `24px` tall, or `hour_height` where that is smaller, and below that the events area scrolls. The all-day band keeps its rows, at most `allday_band_max_rows`, instead of scrolling on its own, so it is no longer a keyboard stop of its own. See [Height in Grid View](https://calendar-card-pro.alexpfau.com/features/layout-appearance#height-in-grid-view)
- **Grid Fits a Sections Slot** - Where a Sections dashboard's Layout tab gives the card a number of rows, grid view now fits its hours to them, down to 24 px an hour, as it does to a `card_height`. List and Columns fill the rows as they fill a `card_height`. See [Card Dimensions & Scrolling](https://calendar-card-pro.alexpfau.com/features/layout-appearance#card-dimensions-scrolling)

### Colors & Lines

- **This Week's Number Matches Today's Tile** - With `show_week_numbers` on, the week-number pill and the week rule were drawn in your theme's primary color at 31%, with the number in the text color. Left unset, they now take the light wash of today's date tile from `today_indicator_color`, with the number in its deeper shade, so the pill above today matches the tile. A `week_number_background_color` you set as a light wash, at an opacity of about a third or less, now draws its number in a deeper shade of itself, and an unset `week_separator_color` follows it. To keep the old look, set `week_number_background_color` and `week_separator_color` to `'color-mix(in srgb, var(--primary-color, #03a9f4) 31%, transparent)'`, or to your own colors, and `week_number_color` to `'var(--primary-text-color)'`. See [Week Numbers & Visual Separators](https://calendar-card-pro.alexpfau.com/features/layout-appearance#week-numbers-visual-separators)
- **Firmer Lines in Columns & Grid** - The line under the date row in column and grid view is now drawn in the theme's text color at 18%, firmer than the divider gray it was, and grid view's lines between days and hours and under the all-day band are drawn at 75% of the divider color instead of 50%. Colors you set are drawn as written, and [Colors & Lines](https://calendar-card-pro.alexpfau.com/guide/upgrading#colors-lines) gives the colors that draw the old lines. See [Grid Lines](https://calendar-card-pro.alexpfau.com/features/grid-view#grid-lines)

### The Editor & Installing

- **Opening the Editor Upgrades a Card** - Opening an older List or Grid card's editor used to stop on a question first: whether the card's top-level values were meant for List or for every layout. The editor now upgrades the card as it opens and says so at the top, with Undo: it reads those values the way that leaves every layout the card can show as it was, keeping them for List where every layout draws them the same either way, with Use Them for Every Layout offered, and sharing them otherwise. A card whose top-level `weather:` names an entity is converted to [weather per layout](https://calendar-card-pro.alexpfau.com/features/weather#weather-per-layout) on opening as well, and looks the same. Nothing is kept until you press Save, and a card never opened in the editor keeps working as it is. See [What the Editor Does on Opening](https://calendar-card-pro.alexpfau.com/guide/upgrading#what-the-editor-does-on-opening)
- **v5.3's Editor Leaves a v6 Card Alone** - The v6 editor saves `config_version: 6`. v5.3 draws such a card as it always did, but its visual editor shows This Card Uses a Newer Configuration and writes nothing; after going back to v5.3, set `config_version: 5` in YAML to edit the card there. Version 6 changes no option's shape: it exists so that a card the v5 editor saved gets the privacy notice above once
- **Essentials Only & Customized Only Are Gone** - Every page now shows every setting folded to one row, and Stored Settings lists everything the card sets, so the two switches that narrowed the editor's panels went with the panels. See [Where Earlier Controls Went](https://calendar-card-pro.alexpfau.com/features/editor#where-earlier-controls-went)
- **A File per Editor Language** - This release has 13 files: the card, the editor, and one file for each of the eleven translated editor languages, such as `editor-de.js` for German, which the editor loads as it opens. The Marketplace and HACS install them all. A manual install needs the file for each editor language it uses, beside `calendar-card-pro.js` and `editor.js`; without it the editor opens in English. See [Manual Installation](https://calendar-card-pro.alexpfau.com/guide/installation#manual-installation)
- **Going Back to v5.3** - v5.3 reads a card v6 saved without breaking, but leaves out what it does not know: a private calendar's events show in full, a card the v6 editor converted shows no weather and loses a height set as Card Height, start hours are ignored, `view: month` opens as a list, and v5.3's editor needs `config_version: 5`. Back up your dashboard YAML first; [Going Back to v5.3](https://calendar-card-pro.alexpfau.com/guide/upgrading#going-back-to-v53) gives each step

## 🐛 Bug Fixes

### Chrome & Edge

- **Muted Colors Turned Pink** - In Chrome and Edge, a muted color lost its hue wherever the card draws a shade of it. The all-day badge's subtle wash of Home Assistant's default blue came out pink in a light theme and maroon in a dark one; text in a muted calendar color, as grid view draws its events by default and as the all-day badge and the Now time draw theirs, came out mauve; and today's date tile turned pink on a muted `today_indicator_color`. They now keep their hue, as Safari always drew them, so with `allday_badge` on, the default badge wash in those browsers turns from pink to light blue
- **Clamped Forecast Words Sat Above the Temperature** - In Chrome and Edge, an event's forecast cut to `max_lines` drew its words 3px above the temperature beside them, and where the words took a line of their own, the row grew by as much. They now line up with the temperature, as Safari drew them

### Languages & Dates

- **Home Assistant in Chinese Drew the Card in English** - Home Assistant names its two Chinese languages `zh-Hans` and `zh-Hant`, which the card did not recognize, so day names, "No events" and relative times all fell back to English. Both now draw the card in Chinese, as do the codes for Hong Kong, Macao and Singapore
- **12-Hour Times in Korean & Chinese** - With a 12-hour clock, a Korean or Chinese card wrote "11:00 AM" in the middle of its own language. It now writes the time of day as the language does, such as 오전 11:00 or 上午11:00
- **Week Numbers on a Week Starting Midweek** - With ISO week numbers and a week that starts on a Tuesday to a Saturday, as Home Assistant's own first day of the week can set it through `first_day_of_week: system`, a week took the number of the ISO week holding as few as one or two of its days, and a list changed number in the middle of the week, drawing its week rule there. Each week now takes the number of the ISO week that holds most of its days
- **A Day-Long Event Read "(24 hr)"** - With `show_duration`, a timed event running from midnight to midnight read "(24 hr)", or "(23 hr)" and "(25 hr)" on the days the clocks change. It now reads "(1 day)"
- **Month Headings Named the Month as a Date Does** - Where Home Assistant fills in date formats the browser lacks for its language, the month heading in the toolbar, month view and search read "Ноября 2026 г." or "Listopada 2026", the form a date uses, in Catalan, Croatian, Czech, Finnish, Greek, Lithuanian, Polish, Russian, Slovak and Ukrainian. It now names the month on its own, as in "Ноябрь 2026 г."

### Grid & Columns

- **A Long Press Opened Nothing** - With `event_tap_action: details`, a press held on an event that can be moved and let go without moving opened nothing in grid view, where list and column view open it. It now opens the event. On a touch screen in Chrome and Edge, the same press could open the event beside it instead
- **Continuation Marks Pointed Backward** - On a right-to-left dashboard, such as one in Hebrew, a grid banner that runs past the days shown drew its ◂ and ▸ marks pointing back at its own title instead of the way the event carries on
- **An All-Day Banner Lost Its Length** - With `show_duration: true`, a grid all-day banner's length disappeared where `show_single_allday_time` or `show_multiday_allday_time` was off, two options that otherwise do nothing in grid view
- **The Rule Under Column Headers Pushed the Events Down** - In column view, `day_header_separator_width` drew its rule below the header's gap and then added the gap again, so turning it on moved every event down. The rule now sits in the middle of `day_header_gap` and moves nothing
- **An Overnight Event Seemed to End at 23:59** - In column view, and in a list with `split_multiday_events`, an event running past midnight read "22:05 - 23:59" on its first day and "0:00 - 1:35" on the next, or "0:00" alone with `show_end_time: false`. The first day now reads as the event does unsplit, "22:05, ends tomorrow at 1:35", and the next "Until 1:35"
- **A Countdown Beside the Title Broke Mid-Phrase** - With `time_position: title`, a countdown or day counter folded into the time wrapped wherever its line ran out, reading "Day 12 of" over "45". It now moves to the next line whole, after its dot

### Weather & Loading

- **The Forecast Froze After a Restart** - After Home Assistant restarted, the events came back but the forecast stayed as it was until the dashboard was reloaded. The card now subscribes to it again until the weather entity has loaded, and dims a forecast that has gone twice its interval without an update, so an old one no longer reads as current. See [When the Forecast Stops Updating](https://calendar-card-pro.alexpfau.com/features/weather#when-the-forecast-stops-updating)
- **A Silent Calendar Held the Card for a Minute** - A calendar that answered neither its live subscription nor the request after it was reported failed only after 60 seconds, 30 for each. The two now share one 30-second wait
- **A Changed Calendar Color Could Stay Old** - A color changed in Home Assistant while the connection was down, or whose read failed, stayed as it was until the dashboard was reloaded. It is now read again on reconnecting and after a failed read. Where Home Assistant refused the card's request for weather words or color updates, the card asked again on every update; it now waits a minute, then longer

### Event Popover & Search

- **A Long Description Pushed Delete Into the Text** - An event with a long description, such as a recipe, ran its text out over the popover or the phone's sheet, with the footer and its Delete button landing in the middle of it, and on a phone held sideways the map shrank to a sliver. The popover now scrolls instead (Thanks @vossov, #895)
- **Return Changed Every Future Event** - Pressing Return in the title of a repeating event's popover saved the change to this and all future events without asking. It now asks which occurrences the change covers, as **Save** does
- **A Shared Event Showed Under One Calendar** - With `filter_duplicates` on, search listed an event merged from several calendars under the first one's name and color and ignored `duplicate_accent_color`, which the card's own row uses. Of a multi-day event drawn a row per day, where later days merge different calendars, it found only the first day's version. A result now names every calendar the event came from and takes the merged color

### Cards & Their Calendars

- **A Card's Own Visibility Was Called Ignored** - A card hidden through Home Assistant's own Visibility tab was told, in the editor and in the browser console, that `visibility` is a calendar option that does nothing there. Only a `visibility` that belongs on a calendar is reported now (Thanks @geekuality, #896)
- **Set It at the Top Level, Where It Did Nothing Either** - An option written in a layout's block that the layout ignores was reported as belonging at the top level, and the editor offered to move it there, where the layout ignores it just the same. The notice now says it has no effect in that layout and offers no move
- **`expand` Looked Pressable Where Nothing Folds** - With `tap_action: expand` or `hold_action: expand`, column and grid view, and a list with no compact limits, drew a pointer, a ripple and a Tab stop, and a press did nothing. They now appear only where the card can fold
- **A Calendar Listed Twice Could Change What a Limit Keeps** - Of two events starting at the same time on a calendar listed twice, such as split by `event_type`, the one drawn first followed the order of the entries rather than the calendar's own, so `compact_events_to_show` or `skip_first_events` could keep a different event than the same calendar listed once
- **An Unquoted `allday_expires_at` Was Ignored Without a Word** - In a dashboard in YAML mode, `allday_expires_at: 14:30` without quotes is read as the number 870, so all-day events stayed until midnight with nothing to say why. The browser console now says to write the time in quotes

### The Editor

- **A Calendar's `filter_field: title` Disappeared** - A `filter_field: title` or `replace_field: title` written out in a calendar's YAML was dropped the next time anything else on that calendar was edited, since Title is what both dropdowns show when nothing is stored. It now stays
- **A Layout's Own Size at Its Default Was Deleted** - A size in a layout's block equal to its default and written as a bare number, such as `column: { event_font_size: 14 }`, or in another notation, such as `140.0`, was read as inherited and removed by the next save, so the layout followed the card-wide value from then on. It now stays the layout's own
- **Edits Dropped a Calendar's Literal Label** - Editing another field of a calendar removed a `label: home-assistant` meant literally under `label_type: text`, a label kept under `label_type: none`, and a `visibility` of `{}` or `[]`. They now stay as written

## Related Issues

- [#239](https://github.com/alexpfau/calendar-card-pro/issues/239) - A month grid view by @chtardif, answered by `view: month`
- [#346](https://github.com/alexpfau/calendar-card-pro/issues/346) - Filter events by time of day by @polklabs, answered by `starts_after` and `starts_before` on each calendar
- [#926](https://github.com/alexpfau/calendar-card-pro/issues/926) - `filter_duplicates`: an option to list the locations of all merged copies by @sim-san, answered by `filter_duplicates: merge_locations`, which @sim-san contributed in #927
- [#899](https://github.com/alexpfau/calendar-card-pro/issues/899) - Show the month on the month separator line by @Erwin-M90, answered by `month_separator_label`
- [#870](https://github.com/alexpfau/calendar-card-pro/issues/870) - A touch-optimized layout by @fugazzy, answered by `toolbar: { size: large }`
- [#212](https://github.com/alexpfau/calendar-card-pro/issues/212) - A private calendar that hides its events' details by @oneyozfest182, which `replace_with` answered in part in v4.1. `private: true` now leaves out everything an event says, in the popover too
- [#895](https://github.com/alexpfau/calendar-card-pro/issues/895) - A long event description overflows its cell in the event popover, with Delete ending up mid-text, by @vossov
- [#896](https://github.com/alexpfau/calendar-card-pro/issues/896) - Card visibility reported as a calendar's visibility by @geekuality
- [#182](https://github.com/alexpfau/calendar-card-pro/issues/182) - Set the card's height in its compact and expanded states by @rpring01. `card_height` and `card_max_height` now size the whole card, in every layout or in one; a height of its own for the expanded state did not ship, so it stays open

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v5.3.0...v6.0.0

---

# Calendar Card Pro v5.3.0

**One card can now show each person their own calendars, and a calendar kept as a log reads newest first, each entry saying how long ago it was.** Countdowns can count in days, wait until an event draws near and leave out a repeat, an event lasting days says which of them it is, and any event can say how long it lasts. One calendar can draw its events smaller or without the weather, today's date can stand out while past days fade, and a second list card can carry on where the first one stops.

Most of that is yours to turn on. Three things change on cards you already have, listed under ⚠️ Changes to Existing Cards: an event that runs a full day or longer into a second date no longer shows "Now", grid view draws a timed one as one banner above the hours, and a finished event on a card with countdowns says how long ago it ended. And a Home Assistant restart can no longer freeze a dashboard whose cards take their colors from Home Assistant.

<a href="https://calendar-card-pro.alexpfau.com/features/core-settings#showing-a-calendar-under-conditions"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_visibility_two_people_dark.png"><img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_visibility_two_people.png" alt="One Family card as two people see it. Signed in as Anna, it shows her working from home now, Leo's afternoon at Grandma's and the family dinner. Signed in as Ben, it shows his business trip on Day 3 of 3, his work under way, Leo's afternoon at Grandma's, his train home and the family dinner. Every event gives its length after its time, and today's date is larger and bold. Select it to read about visibility conditions in the docs" width="450"></picture></a><br>

## 🎉 New Features

### 👥 Each Calendar for the Right People

Showing each person their own calendars used to take a card per person. Each calendar under `entities:` now takes `visibility:`, the conditions a card's own **Visibility** tab sets in Home Assistant, and its events show only while those conditions hold: a work calendar only for the person it belongs to, hidden on holiday, or kept off the kitchen tablet. In the visual editor, each calendar's panel holds Home Assistant's own Visibility editor, which picks people by name. Every condition that editor offers works; `template`, `sun`, `zone`, `device` and a state held for a while need Home Assistant 2026.10 or later. A hidden calendar is off the card for that person: its events, its chip in the calendar filter, its search results and its place among the calendars a new event can go to. This tidies a shared card but is not a privacy control, since everyone with a Home Assistant login can still read every calendar in Home Assistant itself. See [Showing a Calendar Under Conditions](https://calendar-card-pro.alexpfau.com/features/core-settings#showing-a-calendar-under-conditions) (Thanks @dhc25, @hasnaat-k and @Tommatheussen, #368)

### 📜 A Calendar Kept as a Log

A calendar can record what was done as well as plan what is coming: when the lawn was last mowed, when the water filter was changed, who came to the door. Two additions make a card read it that way.

<a href="https://calendar-card-pro.alexpfau.com/guide/house-log"><img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_house_log.png" alt="A list card titled House Log with a month of household jobs, the newest at the top: Dishwasher descaled 27 minutes ago, Water filter changed yesterday, then older entries back to Smoke alarms tested a month ago, each with how long ago it was at the end of its line. Select it to read the House Log story in the docs" width="400"></a><br>

- **How Long Ago** - With `show_countdown` on, a finished event now says how long ago it ended, the countdown read backward: "40 minutes ago", "yesterday", "13 days ago". It needs no option of its own: it appears wherever the card draws countdowns and keeps finished events, and the countdown options below apply to it as well. A long event showing its day counter keeps the counter. See [Counting Up From Past Events](https://calendar-card-pro.alexpfau.com/features/event-content#counting-up-from-past-events) (Thanks @ither, #165)
- **Newest First** - `event_order: latest_first` in the `list:` block reads a list card from the most recent day and event down, and its event limit keeps the most recent entries instead of the oldest. With a window that starts in the past and finished events kept, such as `start_date: today-29`, `days_to_show: 30` and `show_past_events: true`, the card shows the last month of a log with the latest entry on top. List view only. See [Event Order](https://calendar-card-pro.alexpfau.com/features/list-view#event-order) (Thanks @iKaew and @sicrob007, #176)
- **House Log** - A seventh [Example Story](https://calendar-card-pro.alexpfau.com/reference/examples) puts the two together: a [household log](https://calendar-card-pro.alexpfau.com/guide/house-log) of the last 30 days, newest first, with a script that writes an entry and a front-door log as its variation. Quick Setup in the visual editor offers it as a fifth starting point

### ⏳ Countdowns That Say What You Need

"In a month" for a birthday 36 days away, "in 46 days" for something nobody needs to think about yet, and the same "tomorrow" on two bins going out together each say less than they could. Three options settle them, all off by default and each settable per view:

- **Counting in Days** - `countdown_exact_days: true` counts every date after today in days: "in 36 days" or "in 400 days" instead of "in a month" or "in a year", and "in 1 day" instead of "tomorrow". Later today still counts in hours and minutes. In some languages it also rewords shorter countdowns, such as Spanish "dentro de 3 días" for "en 3 días". See [Counting in Days](https://calendar-card-pro.alexpfau.com/features/event-content#counting-in-days) (Thanks @KieranHills, #342)
- **Countdown Range** - `countdown_max_days` shows a countdown only for events starting within that many days: `7` for the week ahead, `0` for today's events alone. See [Countdown Range](https://calendar-card-pro.alexpfau.com/features/event-content#countdown-range) (Thanks @mbrevda, #156)
- **Repeated Countdowns** - `show_countdown: once_per_day` leaves out a countdown that reads exactly like the one above it on the same day, so two bins going out together say "tomorrow" once. Countdowns to events later today always show, since two that read "in 2 hours" can name different times. List and column view; grid view draws every countdown. See [Repeated Countdowns](https://calendar-card-pro.alexpfau.com/features/event-content#repeated-countdowns) (Thanks @snowdd1, #613)

### 🔢 Which Day of a Long Event It Is

Over a 45-day course, a progress bar barely moved and "Now" stayed green on every one of its days, so neither said how far along it was. With `show_progress_bar` on, each row of an event that lasts a full day or longer and runs into a second date now reads "Day 12 of 45" in place of the bar, in list and column view, and once the event has started it takes the countdown's place too, so a later day of a trip reads "Day 3 of 4" rather than "tomorrow". An all-day event over several days, which never had a bar, gains the counter as well. A shorter event, such as a night shift or a single day from midnight to midnight, keeps its bar, and grid view keeps its bars. See [Day Counter](https://calendar-card-pro.alexpfau.com/features/multi-day-events#day-counter) (Thanks @dullabha, #281)

### 🗓️ A Long Timed Event as One Banner in Grid View

An on-call week from Monday 10:00 to Friday 16:00 used to fill five columns of hours in grid view and bury the appointments in them. Grid view now draws a timed event that lasts a full day or longer and runs into a second date as one banner above the hours, beside the all-day events, with its start time at the banner's start and its end time at its end; the popover still shows and changes both. Like an all-day banner, it draws its title and times only. Night shifts and anything shorter keep their blocks. It is on by default, and `multiday_banners: false` in the `time_grid:` block, or on one calendar, keeps the blocks. See [Long Timed Events as Banners](https://calendar-card-pro.alexpfau.com/features/grid-view#long-timed-events-as-banners) (Thanks @loich67, #716)

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_banner_compare.png" alt="The same three days in grid view twice. Above, with multiday_banners: false, Ben's on-call shift from Tuesday 10:00 to Thursday 16:00 fills the hours of all three days and squeezes the appointments beside it. Below, the new default draws it as one bar above the hours, 10:00 at its start and 16:00 at its end, and the appointments take their whole width again. Tuesday's date is faded, and today's, Wednesday, is larger and bold" width="600"><br>

### ⏱️ How Long an Event Lasts

How long "16:00 - 16:30" takes is easy to see; how long "22:05 - 1:35 (+1)" takes is not. `show_duration: true` adds each event's length after its time, or after its title on a grid banner, in parentheses and in the card's language: "16:00 - 16:30 (30 min)", "(1 hr, 45 min)", "(1 day, 8 hr)", "(3 days)". A row that shows only part of a longer event, such as one day of a weekend away, gives the whole length as a total, "(3 days total)". It works in every view, can be set per view, and is off by default. See [Event Duration](https://calendar-card-pro.alexpfau.com/features/event-content#event-duration) (Thanks @Soundistor, #299)

### 🔉 A Quieter Calendar

A calendar that only needs to be there, such as a child's school calendar on a wall panel, can now take less room and less attention than the rest.

- **Smaller or Larger Text** - `text_scale` on a calendar draws the text and icons of its events smaller or larger, `0.75` for three quarters of the card's size, in every view. The popover, search and calendar filter keep the card's sizes. See [Scaling One Calendar's Text](https://calendar-card-pro.alexpfau.com/features/core-settings#scaling-one-calendars-text) (Thanks @BSkando, #150)
- **No Weather Beside It** - `show_weather: false` on a calendar leaves the forecast out beside its events, such as an indoor work schedule's, and keeps it beside every other calendar's and in the day headers. See [Turning Weather Off for One Calendar](https://calendar-card-pro.alexpfau.com/features/weather#turning-weather-off-for-one-calendar) (Thanks @cromelex, #247)

### 📅 Today Stands Out, Past Days Fade

In a week that starts on Monday, today can be anywhere on the card, and the days already gone compete with the days ahead. `today_date_scale` and `today_date_font_weight` draw today's date larger and bolder, date tile included, and `past_date_opacity` fades the dates of past days, which keep their weekend color, only fainter. `past_date_scale` and `past_date_font_weight` set the size and weight of past days' dates. All five change nothing until set, and each can be set per view; in the visual editor they are under Day Header. Each past day also carries a `past-day` class, for card-mod styles. See [Today & Past Days](https://calendar-card-pro.alexpfau.com/features/layout-appearance#today-past-days) (Thanks @codetalker78, #619)

### ⏭️ A Second Card That Carries On

A small card with what is on now, above a card with what comes later, repeated the first card's events in the second. `skip_first_events` in the `list:` block leaves the first events off a list card, so a second card that skips as many events as the first one shows carries on where the first stops, as long as both show the same calendars, dates and filters. The skip holds when the card is expanded, too. List view only. See [Continuing a List on a Second Card](https://calendar-card-pro.alexpfau.com/features/list-view#continuing-a-list-on-a-second-card) (Thanks @loryanstrant, #222)

### 🔎 Search by the Words You Use

The visual editor's search matched only what is on screen and the option names, so someone looking for "AM/PM" or "newest first" found nothing. It now also knows the words people use for a setting whose name says something else: `12h` or `AM/PM` finds Time Format, `hide past` finds Show Past Events, `newest first` finds Event Order and `max events` the event limit, and on a calendar, `exclude` finds its Blocklist and `who sees` its visibility conditions. A translated editor searches by its own language's words. See [Search & Customized Only](https://calendar-card-pro.alexpfau.com/features/editor#search-customized-only)

## ⚠️ Changes to Existing Cards

- **Long Events Show Their Day Instead of "Now"** - An event that lasts a full day or longer and runs into a second date, timed or all-day, is no longer marked "Now" with its time in green in list and column view, on any card. With `show_progress_bar: true` it also reads "Day 2 of 3" on its rows instead of drawing a bar; before, a timed one drew a bar that barely moved and an all-day one drew nothing. A shorter event, such as a night shift, keeps both. See [Day Counter](https://calendar-card-pro.alexpfau.com/features/multi-day-events#day-counter)
- **Long Timed Events Become Banners in Grid View** - A timed event that lasts a full day or longer and runs into a second date, such as an on-call week or a conference from Thursday morning to Friday afternoon, is now one banner above the hours instead of a block on every day it covers, and the events beneath it get their width back. The banner draws its title and times only, without the location, description, weather, countdown or progress bar its blocks showed, and takes a row of the all-day band, where `allday_band_max_rows` applies. To keep the blocks, set `multiday_banners: false` in the `time_grid:` block, or on one calendar. See [Long Timed Events as Banners](https://calendar-card-pro.alexpfau.com/features/grid-view#long-timed-events-as-banners)
- **Finished Events Say How Long Ago** - On a card with `show_countdown` that shows finished events, as every grid card does by default, finished events now read how long ago they ended, such as "2 days ago", where they had no countdown before. Set `show_countdown: false` in the view to go without. See [Counting Up From Past Events](https://calendar-card-pro.alexpfau.com/features/event-content#counting-up-from-past-events)

## 🐛 Bug Fixes

### Older iPhones & iPads

- **No Event Text on Safari 15.4 to 16.x** - Since v5.2.0, iPhones and iPads on iOS or iPadOS 15.4 to 16.x, among them iPads that stop at iPadOS 15 or 16 and run the Companion app, drew each day's date and accent bar but no event titles and no `empty_day_text`, in list, column and grid view. The card now draws them there as it did in v5.1. (Thanks @adamdougal, #877)

### Home Assistant Restarts

- **A Restart Could Freeze the Dashboard** - On a card that takes its colors from Home Assistant (`accent_color: home-assistant`, card-wide or on a calendar), a failed read of Home Assistant's entity registry made the card redraw, and every redraw read it again, with no pause between. Where a card appeared while Home Assistant was restarting, such as on switching views or opening the editor, the browser tab could freeze for good, and stayed frozen after Home Assistant was back. A failed read now waits a minute before trying again, longer each time, and tries again at once when the connection returns

### Grid

- **A Short Block's Title Never Scrolled** - In grid view, a block too short for its usual title row, such as a one-hour event on a card whose `height` squeezes the hours, draws its title on one fitted line, and with `scroll_long_titles: true` that line stayed still while longer blocks scrolled. It now scrolls with them (Thanks @kaikri31, #820)

### The Editor

- **Search Left Matches Behind Closed Groups** - A search opened the editor's panels but not the collapsible groups inside them, so searching `color` left five matches behind the closed Weekend Colors, Time and Location headings. Every group a search or Customized Only keeps now opens, and clearing the search closes them again
- **Essentials Only Hid What a Card Sets** - Essentials Only, which your browser remembers for every card, hid settings the card had set, such as an event font size or a calendar's blocklist. It now keeps the essentials plus everything in the card's YAML

## Related Issues

- [#368](https://github.com/alexpfau/calendar-card-pro/issues/368) - Per-entity visibility conditions by @alexpfau, as @dhc25, @hasnaat-k and @Tommatheussen asked, answered by `visibility` on each calendar
- [#231](https://github.com/alexpfau/calendar-card-pro/issues/231) - Show calendar for specific users only by @Tommatheussen, answered by `visibility` on each calendar
- [#165](https://github.com/alexpfau/calendar-card-pro/issues/165) - Count up from a past event, "13 days ago", by @ither
- [#176](https://github.com/alexpfau/calendar-card-pro/issues/176) - Sort events newest first, for calendars used as a log, by @iKaew, with @sicrob007's ask that the event limit keep the most recent
- [#342](https://github.com/alexpfau/calendar-card-pro/issues/342) - Show the countdown in exact days, not "in a month", by @KieranHills
- [#156](https://github.com/alexpfau/calendar-card-pro/issues/156) - Only show the countdown for events inside a configurable horizon by @mbrevda
- [#613](https://github.com/alexpfau/calendar-card-pro/issues/613) - Only show one countdown for multiple events on future date by @snowdd1
- [#281](https://github.com/alexpfau/calendar-card-pro/issues/281) - Show which day of a multi-day event is running, "day 12 of 45", by @dullabha
- [#716](https://github.com/alexpfau/calendar-card-pro/issues/716) - Option to display timed multi-day events as banners in Grid view by @loich67. Banners became the default rather than an option, and `multiday_banners: false` keeps the blocks
- [#299](https://github.com/alexpfau/calendar-card-pro/issues/299) - Show an event's duration alongside its time by @Soundistor
- [#150](https://github.com/alexpfau/calendar-card-pro/issues/150) - Scale a calendar's event text, to make some calendars less prominent, by @BSkando
- [#247](https://github.com/alexpfau/calendar-card-pro/issues/247) - Turn weather off for an individual calendar by @cromelex
- [#619](https://github.com/alexpfau/calendar-card-pro/issues/619) - Style past, today and future day headings separately, including weight and size, by @codetalker78. Today's and past days' size and weight shipped, and past days fade; italic and a color of their own for past days are possible with card-mod through the new `past-day` class
- [#222](https://github.com/alexpfau/calendar-card-pro/issues/222) - Skip the first N events, so a second card can continue the list, by @loryanstrant
- [#820](https://github.com/alexpfau/calendar-card-pro/issues/820) - 1 hour event wont scroll title text by @kaikri31
- [#876](https://github.com/alexpfau/calendar-card-pro/issues/876) - No event text in any view on Safari 15.4–16.x (iPadOS 15/16) since v5.2.0 by @adamdougal

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v5.2.0...v5.3.0

---

# Calendar Card Pro v5.2.0

**Start a card from an Example Story and answer a few questions, instead of working through the whole editor.** Quick Setup, at the top of the visual editor, builds one of four stories on your own calendars, and Essentials Only cuts the editor down to the settings most cards need. The calendar filter gains Show all and Hide all and can leave a calendar out, grid view can shade today's column, a holiday two calendars share can be drawn once, and a long title beside the time now wraps.

Most of the rest needs no setting and applies wherever it is needed: the end of a multi-day event reads the way each language writes a date, which changes it in 36 of the card's 38 languages, Thai, Vietnamese and other scripts keep the marks above and below their letters, times keep their order where the card's language runs the other way from the dashboard, and older iPhones and iPads draw colors they had lost, with Safari 16.4 and 16.5 no longer crashing on a tinted event. Two things change on cards you already have; they are listed under ⚠️ Changes to Existing Cards.

<a href="https://calendar-card-pro.alexpfau.com/features/editor#quick-setup"><img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_quick_setup.png" alt="Home Assistant's card editor with Quick Setup open on its first step: five stories to start from, Family Hub picked, and the preview beside it already drawing the Hub card. Select it to read about Quick Setup in the docs" width="600"></a><br>

## 🎉 New Features

### 🪄 Quick Setup & an Easier Editor

Configuring the card used to mean knowing which of the editor's panels held what you wanted. **Quick Setup**, at the top of the visual editor, starts from one of four [Example Stories](https://calendar-card-pro.alexpfau.com/reference/examples): the Family Hub, Now & Next, Today & Tomorrow or Birthdays & Holidays. It then asks only what a story cannot know about your home, the title, your calendars, your weather, the toolbar and what a tap should do, and ends on a review with Apply. The preview follows every answer, and Cancel puts the card back exactly as it was. Each calendar keeps its own settings, calendars without a color take the story's colors in order, as far as they go, and keys the card does not own, such as `card_mod` or `grid_options`, stay as they are. See [Quick Setup](https://calendar-card-pro.alexpfau.com/features/editor#quick-setup).

- **Essentials Only** - A switch beside Customized Only cuts the editor down to about twenty settings most cards need, and says how many it hides. A search sets it aside, and your browser remembers it for every card. See [Essentials Only](https://calendar-card-pro.alexpfau.com/features/editor#essentials-only)
- **Options in the Wrong Place, Found & Moved** - An option written where the card does not read it, such as `toolbar` inside `time_grid:` or `hour_height` at the top level, does nothing on the dashboard and says nothing about it. The editor now lists each such line at the top, says where it works, and offers to move it there when that place is free. See [Options the Card Ignores](https://calendar-card-pro.alexpfau.com/features/editor#options-the-card-ignores)
- **Your Weather in the Card Picker** - On Home Assistant 2026.6 or later, the card picker's Interactive List and Interactive Time Grid now show your home's forecast where Home Assistant has exactly one weather entity. See [Adding the Card to Your Dashboard](https://calendar-card-pro.alexpfau.com/guide/usage#adding-the-card-to-your-dashboard)

### 👁️ Show All & Hide All in the Calendar Filter

To see one person's week on a family card, press **Hide all**, then tick that person's calendar; **Show all** brings every calendar back. The two buttons head every menu the calendar filter opens, including the one the chips fold into on a narrow card. Like the checkboxes, they change only what this device shows, and other cards with the same configuration follow. See [Showing & Hiding Calendars](https://calendar-card-pro.alexpfau.com/features/header-toolbar#showing-hiding-calendars) (#770)

### 🙈 A Calendar That Stays Out of the Filter

A calendar that is on the card only to be seen, such as school holidays drawn in a child's color, took a chip nobody would press. `show_in_legend: false` on that calendar leaves it out of the calendar filter, chip and menu row alike, and its events always show, since nothing is left that could hide them. It was asked for on the Home Assistant community forum. See [Leaving a Calendar Out of the Filter](https://calendar-card-pro.alexpfau.com/features/header-toolbar#leaving-a-calendar-out-of-the-filter).

### 📍 Today's Column, Shaded

In a week grid, only the small date tile told today apart, which is hard to find at a glance on a wall or an e-ink display. `today_background_color` in the `time_grid:` block tints today's column from just under the date row down, as weekend shading tints a weekend, and on a weekend today's color takes the weekend's place. It is off by default. See [Shading Today](https://calendar-card-pro.alexpfau.com/features/grid-view#shading-today).

### 🎉 A Holiday Two Calendars Share, Drawn Once

Home Assistant's Holiday integration writes each calendar's own name into every event's location, so a holiday in two regional calendars reached the card as two events, and `filter_duplicates: true` rightly kept both. `filter_duplicates: ignore_location` matches copies on their title, start and end alone, and keeps the one from the calendar listed first. `true` matches exactly as before, location included, and the editor's Filter Duplicates switch is now a choice of all three. See [Filtering Duplicate Events](https://calendar-card-pro.alexpfau.com/features/filtering#filtering-duplicate-events) (Thanks @rudiratlos, #705)

## ⚠️ Changes to Existing Cards

- **A Long Title Beside the Time Wraps** - In v5.1, a title too long for its line beside the time (`time_position: title`) scrolled, whatever `scroll_long_titles` said. It now wraps over as many lines as it needs, as every other title does, and the time ends its last line, or takes a line of its own where that line has no room; the two never overlap. The title's lines stop where the time ends, as far from the card's edge as every other time. `title_max_lines: 1` keeps the title on one line, ending in "…", and `scroll_long_titles: true` scrolls it as before. See [Time Beside the Title](https://calendar-card-pro.alexpfau.com/features/event-content#time-beside-the-title) (Thanks @Gloomyeye, #37, for the e-ink case)
- **Icelandic Cards in Chrome Fall Back to English** - Chrome has no Icelandic date data, so where Home Assistant runs in another language, an Icelandic card wrote "Now", countdowns and dates in the browser's own language, such as "Jetzt" and "in 3 Stunden" in a German Chrome, beside an English toolbar. They now fall back to English throughout, as the card's own words do. With Home Assistant's time format set to System, a browser whose own language Chrome has no data for now picks 12- or 24-hour time the English way too; `time_24h: true` keeps 24-hour times

## 🐛 Bug Fixes

### Languages & Scripts

- **A Multi-Day Event's End Read Like a Heading** - The end of a multi-day event was built from the card's own capitalized month abbreviations in one of three fixed orders, so in most languages it read like a column heading in the middle of a sentence: Czech "do Pátek, 23 Říj", Korean "~ 금요일, 23 10월 에 17:00". The browser now writes that date in the card's language, so its order, punctuation and month follow the language: "do pátku 23. října", "~ 10월 23일 금요일 17:00". US English reads as before
- **The Words Around It Were Wrong** - The weekday after "until" was capitalized, in the wrong case or without its article in Czech, Slovak, Croatian, Slovenian, Estonian, Latvian, Lithuanian, Finnish, Hungarian, Catalan, Romanian, Greek and Spanish, and the word before the time was wrong in Hungarian ("itt:"), Korean, Turkish, Slovak, Ukrainian, Lithuanian and Chinese. Catalan read "acaba damà" for "acaba demà", and Norwegian put two spaces after "kl.". Each now reads as Home Assistant and the language's own date patterns write it: Hungarian "holnap 0:30-kor ér véget", Chinese "明天 0:30 结束"
- **A Western Comma in Chinese & Thai** - "整天, 明天结束" is "整天，明天结束" now, and Thai joins the two parts of an event's time with a space, as Thai writes a pause
- **Two Korean Editor Labels Read Like Others** - In the visual editor in Korean, the today indicator's icon and the weather's Nowhere option had the same names as other controls; each now reads as its own
- **Nynorsk Read Partly in English** - Chrome carries no Nynorsk data of its own, so where Home Assistant ran in another language, a Nynorsk card drew "Now", its countdowns, the toolbar's dates and "Today" in the browser's language, usually English. They now fall back to Bokmål
- **Home Assistant in Icelandic or Nynorsk Took Over Every Card's Dates** - Chrome has no date data for Icelandic or Nynorsk, so a Home Assistant running in either replaces the browser's date formatting with its own, holding only that language, and every card on the dashboard wrote through it: a German card under an Icelandic Home Assistant read "Núna", "eftir 3 klukkustundir" and "á morgun". The card now loads its own language into that formatting from Home Assistant and redraws once it has. Until then, or where Home Assistant cannot serve it, the card shows what it showed before
- **Marks Above & Below the Line Were Cut** - Wherever the card cuts text to a number of lines (the time, location and description, a title with `title_max_lines`, and grid titles), Thai tone marks, Vietnamese stacked accents, and Devanagari, Khmer, Burmese and Arabic marks lost their tips, so "สิ้นสุดพรุ่งนี้" drew as "สินสุดพรุ่งนี". Letters leaning past the start or end of a field, a chip, the month or the weather lost an edge, the chips trimmed the tails of letters such as g, p and y, and a sliver of the next, hidden line could show under a title capped with `title_max_lines`. These are drawn whole now, and nothing moves to make room. A weather condition capped with `weather.event.max_lines` still cuts Thai marks above its first line

### Right-to-Left

- **Times Read Backwards Where the Card's Language Runs the Other Way** - An English card on a Hebrew dashboard drew a range as "17:00 - 16:00" and a multi-day end as "until Friday, Nov 13 at 2:00 22:00", a Turkish countdown on such a dashboard read "saat sonra 6", and a Hebrew card on an English dashboard did the same the other way round. Every Arabic or Persian Home Assistant got this without setting anything, because the card has no Arabic or Persian and draws in English there. The card's own times, countdowns and dates now keep their order, and so do the dates in the toolbar's tooltips
- **One-Line Titles Lost Their Beginning** - With reduced motion on, `scroll_long_titles` cuts a long title with "…" rather than scrolling it, and a title running the other way from the dashboard, such as a Hebrew title on an English dashboard, was cut at its beginning instead of its end

### Older Browsers

- **Safari 16.4 & 16.5 Could Crash on a Tinted Event** - Since v5.0, hovering over or pressing a tinted event in column or grid view, where grid view tints events by default, crashed the whole page on Safari 16.4 and 16.5. Safari before 18 now washes such an event in the card's accent, as it does an untinted one. A color of your own or your theme's that holds `currentColor` can still crash those two versions, and the installation guide now says so; updating to Safari 16.6 or later fixes it. See [Browser Support](https://calendar-card-pro.alexpfau.com/guide/installation#browser-support)
- **Colors Went Missing Before Safari 16.2** - On iPhones and iPads that stop at iOS 15, and in Chrome before 111, the card lost most of the colors it mixes: the toolbar's pills, the chips' tint, the progress bar's track, the loading spinner, focus rings, grid view's hour lines, day separators and weekend shading, the week number pill, and a filled all-day pill, whose label then vanished. They now draw in gray, or in the solid color where a pill is filled

### Events, Popover & Grid

- **List Rows Sat 2px Low on Cards With an Event Action** - Since v5.0, on a list card with an `event_tap_action` or `event_hold_action`, each event's title and time sat about 2px below the middle of its accent bar. They are centered again
- **A Capped Title Could End in "-…"** - A title cut by `title_max_lines` in the middle of a word could end in a stray hyphen before its "…"
- **Add Could Slip Below the Screen** - A new event's Cancel and Add appear once something is typed, so a popover opened low on a short screen could push Add past the screen's bottom edge, out of reach; opening the date or a map loading did the same, and on a phone the keyboard covered the sheet, title included. The popover now moves only as far as it must to stay in sight, stands on the keyboard, and keeps its buttons at its foot when its content has to scroll
- **Unreadable Lists in the Popover in Dark Mode** - In Chrome and Edge on Windows and Linux, with Home Assistant in dark mode, the popover's calendar picker and the lists for repeating events opened as light text on white, so only the highlighted row could be read (Thanks @Laeress, #775)
- **Search Results Behind the Keyboard** - On a phone, the search panel's lower results ran behind the on-screen keyboard, and held sideways with the magnifier low on the screen, the search field itself could sit behind it. The panel now keeps the field and its results above the keyboard, as the popover does
- **A Hold Beside a Grid Event Could Move It** - On touch screens running Chrome, Edge or Home Assistant's Android app, a finger held on an empty slot close to an event, meant to draw a new one, could grab that event instead, and dropping it moved the event in its calendar. A press now acts where the finger is: it draws or adds there wherever a tap on a day adds, and otherwise may still open the event, but never lifts it

### Loading & the Editor

- **Cards That Named the First Weekday Differently Loaded Twice** - Two cards showing the same calendars, one with `first_day_of_week: system` and one naming the same weekday, kept separate copies and asked Home Assistant twice. And after a change in your profile moved a week-relative card to another week, a calendar failing in that week kept drawing the old week's events, and waited longer before trying again
- **The Editor Deleted a Line From `list:`** - An option in the `list:` block that does not belong there was deleted from your YAML on the next unrelated edit in the visual editor. It is now kept, and listed under [Options the Card Ignores](https://calendar-card-pro.alexpfau.com/features/editor#options-the-card-ignores)

## Related Issues

- [#775](https://github.com/alexpfau/calendar-card-pro/issues/775) - Event popover's calendar dropdown shows light text on a white list in dark mode by @Laeress
- [#705](https://github.com/alexpfau/calendar-card-pro/issues/705) - Treat events as duplicates even when their locations differ by @rudiratlos, answered by `filter_duplicates: ignore_location`
- [#770](https://github.com/alexpfau/calendar-card-pro/issues/770) - "Show all" and "Hide all" in the calendar filter's menu by @alexpfau
- [#37](https://github.com/alexpfau/calendar-card-pro/issues/37) - Time and title on the same line by @perolamlarsson, with @Gloomyeye's follow-up for an e-ink display, answered by titles that wrap beside the time

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v5.1.0...v5.2.0

---

# Calendar Card Pro v5.1.0

**Open, change, move and add events right on the card.** A tapped event can now open in the card's own popover, where you change it where it is shown, move it to another calendar or delete it, and in grid view you draw a new event across the hours it should cover and drag an existing one to another time or day. A search in the toolbar looks through the card's events a year back and ahead, a swipe pages through the days, and the toolbar takes buttons of your own.

Most of that is yours to turn on. Three things reach every card without a setting: on Home Assistant 2026.5 or later, an event changed anywhere appears on every open dashboard as soon as Home Assistant knows of it, with no polling; when a dashboard opens, a slow calendar no longer holds back the others; and the card redraws far less often while nothing it shows has changed. A few things change on cards you already have; they are listed under ⚠️ Changes to Existing Cards, below the new features.

🎬 To see it at work, watch the Family Hub [on a kitchen wall](https://calendar-card-pro.alexpfau.com/guide/family-calendar#see-it) and [on a phone](https://calendar-card-pro.alexpfau.com/guide/family-calendar#across-different-screens), and the [Family Agenda](https://calendar-card-pro.alexpfau.com/guide/one-calendar-many-purposes#see-it) on a hallway tablet. In the docs, each of the larger new features has a short clip at the top of its section.

<a href="https://calendar-card-pro.alexpfau.com/guide/family-calendar#see-it"><img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/journey_family_hub_wall_poster.jpg" alt="The Family Hub's week in grid view, as the kitchen wall tablet shows it, with the toolbar and a chip for each calendar. Select it to watch the video in the docs" width="600"></a><br>

## 🎉 New Features

### 💬 The Card's Own Event Popover

In v5.0 a tapped event opened Home Assistant's event dialog. With `event_tap_action: details` it now opens a popover that belongs to the card: beside the event on a wide screen, as a sheet from the bottom on a phone, light or dark with your theme.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_popover_edit.webp" alt="Editing an event in the card's popover: switching on All day" width="600"><br>

- **Change an Event Where It Is Shown** - There is no Edit button. Tap the title, the date line, the location or the description and change it right there, and the popover saves when it closes. Once something has changed, **Cancel** and **Save** appear, and Escape throws the change away. A repeating event asks whether you mean this occurrence or this and all future ones, and Repeat offers the daily, weekly, monthly and yearly rules Home Assistant's own editor offers
- **Move It to Another Calendar** - Tap the event's calendar and pick another of the card's calendars. A repeating event moves one occurrence, or the whole series from that occurrence on where the series can move whole
- **Delete It** - Where the calendar allows deleting, **Delete** sits at the bottom of the popover and asks first
- **A Map for the Place** - On Home Assistant 2026.10 or later, a location that names one of your zones, or a town or city the card can place, gets a small map, and anything else a pin that opens a Google Maps search. Town and city names are looked up with Open-Meteo's free geocoding service, and [the docs say exactly what leaves your home](https://calendar-card-pro.alexpfau.com/features/actions#maps-locations)
- **Links in the Description** - Web addresses in an event's description open in a new tab
- **Add in the Same Place** - The add button opens the popover on a new event, below the button, and its calendar picker lists only the card's calendars that accept new events. Every word in the popover is Home Assistant's own, in your profile's language
- **Which Calendars You Can Edit** - Adding, changing, dragging and deleting follow what each calendar's integration declares to Home Assistant. A Local Calendar does all of it, which makes it a good one to try first; a Google calendar adds and deletes; CalDAV, iCloud included, only adds. For changing and deleting CalDAV events there is the custom integration [CalDAV Complete](https://github.com/ivenos/ha_caldav). See [What Each Integration Allows](https://calendar-card-pro.alexpfau.com/features/actions#what-each-integration-allows)

`allow_event_edit: false` and `allow_event_delete: false` still take editing and Delete away on a wall tablet, and a calendar's own `show_location: false` or `show_description: false` keeps those fields out of the popover as well. See [The Event Popover](https://calendar-card-pro.alexpfau.com/features/actions#the-event-popover) and [Editing & Deleting Events](https://calendar-card-pro.alexpfau.com/features/actions#editing-deleting-events).

### ✍️ Tap or Draw to Add an Event

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_grid_draw.webp" alt="Drawing a new event in grid view and naming it in the popover" width="600"><br>

- **Tap a Day to Add an Event There** - `day_tap_action: add-event` opens a new event on the day you tapped, wherever that day shows no event, in all three layouts: a date, an empty column, or an empty spot of the grid at that hour. Each date is also a button for the keyboard
- **Draw a New Event in Grid View** - With the same option, a tap in the grid adds an event at that quarter hour, and a hold and drag, or a press and drag with a mouse, draws it across the hours and days it should cover. A tap on the all-day band adds an all-day event. The new event is drawn as it will look once saved, in its calendar's colors, and follows the popover while you type

See [Tapping a Day to Add an Event](https://calendar-card-pro.alexpfau.com/features/actions#tapping-a-day-to-add-an-event) and [Drawing an Event in Grid View](https://calendar-card-pro.alexpfau.com/features/actions#drawing-an-event-in-grid-view).

### ✋ Drag an Event to Another Time or Day

In grid view, a timed event that starts and ends on one day moves with a drag: with a mouse at once, on a touch screen after holding it for half a second. It snaps to quarter hours and keeps its length, and a repeating event asks which occurrences move. There is no option of its own; it comes with `event_tap_action: details` or `event_hold_action: details`, on a calendar that allows changing events, such as a Local Calendar. See [Moving Events by Drag](https://calendar-card-pro.alexpfau.com/features/grid-view#moving-events-by-drag).

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_grid_drag.webp" alt="Dragging an event to another day in grid view" width="600"><br>

### 🔍 Search the Card's Events

A magnifier at the end of the toolbar finds the card's events a year back and a year ahead by their title, location or description, whatever the case and the accents, so "zurich" finds "Zürich". Upcoming events come first, grouped by month; pick one and the card pages to its day and rings it, wherever that page can show it. It is on wherever the toolbar shows its date navigation, and `search: false` takes it away. See [Searching the Card](https://calendar-card-pro.alexpfau.com/features/header-toolbar#searching-the-card).

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_search.webp" alt="Searching the card from the toolbar and jumping to a result" width="600"><br>

### 👆 Swipe, Tap & Hold

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_swipe.webp" alt="Swiping to page a list card on a phone" width="316"><br>

- **Swipe to Page** - On a touch screen, a swipe across the days pages exactly as the toolbar's arrows do, mirrored on a right-to-left dashboard. The days follow your finger a little and the new page slides in; with reduced motion on, the page simply changes. It comes with the toolbar's date navigation and needs no option of its own
- **Hold an Event for Its Details** - `event_hold_action: details` opens the popover on a hold, so a tap stays free for something else
- **Your Own Event Actions, With the Event's Fields** - `event_tap_action` and `event_hold_action` take Home Assistant's own actions, and `{title}`, `{start}`, `{end}`, `{all_day}`, `{location}`, `{description}` and `{calendar}` fill in the pressed event's values, such as a `url` built from its title. An event's text only ever fills an action's data, its confirmation text, or the part of a link after its `?` or `#`, so whoever writes the calendar cannot choose which service runs or where a link goes
- **Three More Card Actions** - `add-event`, `reset` and `back` join `expand` and `refresh` for the card's `tap_action` and `hold_action`. `back` returns to the page you came from, or where there is none, to the dashboard's first view or a `navigation_path` of your own

See [Paging Through Dates](https://calendar-card-pro.alexpfau.com/features/header-toolbar#paging-through-dates), [Holding an Event](https://calendar-card-pro.alexpfau.com/features/actions#holding-an-event), [Using the Event's Fields in an Action](https://calendar-card-pro.alexpfau.com/features/actions#using-the-events-fields-in-an-action) and [Available Actions](https://calendar-card-pro.alexpfau.com/features/actions#available-actions).

### 🧰 Your Own Toolbar Buttons

`toolbar: { buttons: [...] }` adds buttons of your own after the add button, each with an icon, a name and a tap action: back to the page you came from, a light, another dashboard. On a narrow card they fold, one at a time, into a single ⋮ menu. See [Your Own Buttons](https://calendar-card-pro.alexpfau.com/features/header-toolbar#your-own-buttons).

### 🔗 Links in Event Rows

`open_links: true` turns every web address in an event's location and description into a link in list and column view, so a video call or a booking page is one tap away. Links are drawn only on cards whose events do nothing of their own when pressed, so a press on a link is never also a press on its event. See [Links in Events](https://calendar-card-pro.alexpfau.com/features/actions#links-in-events).

### 🏷️ A Name for Each Calendar

A calendar's `name` now names it wherever the card does: in the toolbar's chips and filter menu, in the notice for a calendar that could not load, to screen readers in grid view, and in the popover. Without one, the card uses Home Assistant's name, as before. See [Naming a Calendar in the Card](https://calendar-card-pro.alexpfau.com/features/core-settings#naming-a-calendar-in-the-card).

### ⏱️ The Time Beside the Title

`time_position: title` puts an event's time on the same line as its title in list and column view, so each event takes a line less, and a title too long for what is left scrolls. ⚠️ It needs a wide event row, about a 360 px list card or a 280 px column; on anything narrower, keep the default `below`. See [Time Beside the Title](https://calendar-card-pro.alexpfau.com/features/event-content#time-beside-the-title).

### 🧩 Two Interactive Starting Points in the Card Picker

On Home Assistant 2026.6 or later, picking a calendar in the card picker's **By entity** tab now offers **Calendar Card Pro - Interactive List** and **Calendar Card Pro - Interactive Time Grid** first. They start with the toolbar, the event popover and tap to add turned on, so a new card can page, search, edit and add from the start. Existing cards and every default are unchanged. The help icon in Home Assistant's card editor now opens the documentation site. See [Adding the Card to Your Dashboard](https://calendar-card-pro.alexpfau.com/guide/usage#adding-the-card-to-your-dashboard).

## ⚡ Live Updates & Faster Loads

None of this needs a setting, so every card gets it.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/clip_live_updates.webp" alt="A phone adds an event and then deletes it, and the grid on a tablet beside it follows without being touched" width="600"><br>

- **Changes Appear Everywhere at Once** - On Home Assistant 2026.5 or later, the card subscribes to each calendar it shows, and Home Assistant sends that calendar's events again whenever they change. An event added, moved or deleted on the card, in Home Assistant, on a phone or in the calendar's own app appears on every open dashboard as soon as Home Assistant knows of it: within seconds for a Local Calendar, at the integration's next sync for Google and CalDAV. There is no polling while live; older Home Assistant keeps polling as before. See [Live Updates](https://calendar-card-pro.alexpfau.com/features/performance#live-updates)
- **A Slow Calendar No Longer Holds Back the Rest** - When a dashboard opens with nothing cached, each calendar is drawn as soon as it answers. With one calendar three seconds late, the others now appear in under a second rather than after more than three
- **Less Work Between Changes** - The card used to redraw for every state change in the house. It now redraws only when something it shows has changed, plus once a minute to keep countdowns and progress bars moving
- **A Bigger Card, a Smaller Editor** - The card file every dashboard loads grew with this release's features, from 403 KB to 552 KB, or from 113 KB to 155 KB compressed (gzip -9), which is what a HACS install sends. The visual editor, loaded only when you open it, shrank from 578 KB to 466 KB, or from 168 KB to 144 KB compressed

## ⚠️ Changes to Existing Cards

- **Event Details Open in the Card's Popover** - `event_tap_action: details` and the toolbar's add button open the card's own popover instead of Home Assistant's dialogs
- **A Search Button in Your Toolbar** - A toolbar with date navigation gains the search magnifier at the end of its top row. `toolbar: { search: false }` takes it away
- **Swipes and Empty Toolbar Space** - On a card with the toolbar's date navigation, a sideways swipe now pages. A press on the toolbar's empty space now runs the card's `tap_action` or `hold_action`, as a press on its title always did
- **Home Assistant Actions on Events Now Run** - v5.0 left a tap on an event to the card's `tap_action` for any `event_tap_action` other than `details`. An action such as `navigate` or `url` set there now runs instead
- **`refresh_interval` Applies Only When Not Live** - On Home Assistant 2026.5 or later the card no longer polls; `refresh_interval` applies to older versions, and to a calendar whose integration cannot be read until it can again
- **`allday_expires_at` Retires on Time** - With past events hidden, an all-day event now leaves the card at the time you set, even when nothing else in Home Assistant changes. Before, it waited for the card's next redraw
- **Colors Mix in Oklab** - Accents, tints and the today tile are now mixed in Oklab rather than OKLCH. On the default themes in current browsers nothing changes; on a theme whose text or card color is a tinted gray, mixed colors shift slightly, because they no longer take on that gray's hue
- **The `pulse` Today Indicator Sits Centered** - In list view it was drawn off-center by half its size, down and to one side, so it moves on list cards that use it. It also holds still when the device asks for reduced motion
- **`today_indicator` Keywords in Any Casing** - `Tile`, `Dot`, `Pulse` and `Glow` now draw the indicator rather than the word
- **Card-Mod on the Filter Menu** - A background that card-mod gives `.legend-menu` now applies exactly as written, so make it opaque, or events show through the menu
- **The Visual Editor Keeps What You Wrote** - Saving in the editor, or answering its upgrade question, no longer deletes the lines you had written out at their default value
- **Right-to-Left Layout** - On a right-to-left dashboard the list now mirrors (see the fixes below), and `today_indicator_position` counts from the right. A card-mod rule that sets `left` on `.today-indicator` may need a look

## 🐛 Bug Fixes

### Compatibility

- **The Card Crashed Android 7 Wall Panels and Old Headless Chromium** - On Chromium 119, the version in Android 7 wall displays such as the Shelly Wall Display and in some headless screenshot add-ons, a dashboard with the card crashed shortly after loading, or the screenshot timed out. On Chrome 122 to 124, today's tinted tile and the running event's green time were missing. The color formulas behind them now wait for Chrome 125, and older versions get simpler ones; [Browser Support](https://calendar-card-pro.alexpfau.com/guide/installation#browser-support) says which versions run the card (Thanks @twomore for testing it on the panel, #742, and @MarioKuester, #746)
- **Colors Drifted Toward an Unrelated Hue** - The running event's green time turned gold on Chrome 125 to 131, and on a theme with a tinted gray text or card color, calendar colors and accents drifted toward that gray's hue in every browser. The all-day badge did the same since v4.1. Mixing in Oklab keeps every color on its own hue

### Right-to-Left

- **The List Kept Its Left-to-Right Layout** - On a Home Assistant in Hebrew, Arabic or Persian, the list's dates, separators, today dot, progress bar and loading ring stayed where a left-to-right dashboard has them. They now mirror. On a left-to-right dashboard, a Hebrew label before a Hebrew title no longer jumps to the title's far end
- **Icons, Labels & Countdowns Touched Their Neighbors** - The clock, pin and info icons, calendar labels and the weather badge sat flush against the text beside them, the UV index ran into the temperature, the dot before a countdown lost its space on one side, a Hebrew grid label's colon jumped to the wrong end, and the filter menu's rows were not mirrored
- **12-Hour Times Read Out of Order** - A range came out as "AM - 12:30 PM 11:30", and the grid's hours as "AM 9"
- **Titles Written the Other Way Were Cut at Their Start** - With `title_max_lines`, an English title on a Hebrew dashboard, or the reverse, lost its beginning ("…uarterly planning") rather than its end, and right-to-left weather details came out in the wrong order

### Loading & Refreshing

- **The New Day Arrived Late at Midnight** - A card whose dates follow today showed the newest day without its events after midnight until its next refresh, up to 30 minutes later by default, and the time grid stayed on yesterday for up to a minute
- **Deleted Events Stayed While Another Calendar Was Down** - While one calendar could not be reached, another calendar emptied of its events could go on showing them until the first came back, and a failing calendar's last events could vanish before the 24 hours the card promises to keep them
- **An Emptied Calendar Refilled Itself** - In a browser whose storage was full, a calendar that had emptied and then failed to load showed its old events again for up to a day. Where storage is full, blocked or private, cards that share calendars also now share what they loaded, rather than each asking Home Assistant again
- **Added Days Flashed "No Events"** - Raising `days_to_show` drew the new days as empty for a moment before their events loaded
- **A New First Weekday Left a Day Empty** - With `first_day_of_week: system` and a week-relative `start_date`, changing the first day of the week or the language in your profile showed the new week with the day it gained empty until the next refresh
- **Old Events After a Write** - With `refresh_on_navigate: false`, an event added, changed or deleted from the card could still show its old state on a reload or on another card until the next refresh
- **The Corner Spinner Blinked** - The small loading spinner flashed on routine background refreshes; it now waits 150 ms, as the refresh button does

### Events & Layout

- **Broken HTML in a Description Could Freeze the Dashboard** - An event whose description held tags that never close took seconds to draw, every time the card drew it, and anyone who can write to a calendar could do that. It now takes milliseconds
- **A Day Went Missing Where Clocks Change at Midnight** - In time zones such as the Azores, Chile, Lebanon and Cuba, a multi-day all-day event lost a day across the night the clocks changed, most visibly in column view, and in grid view an event carried over from the evening before started an hour down
- **A Grid Event Running Past Midnight Never Said When It Ended** - In grid view, an event running into the next day showed only its start time, so on the last day the card shows, or below the hours it draws, its end appeared nowhere. Its first block now reads "22:05 - 1:35 (+1)", the number counting the days to the end, and one running until the midnight after it starts reads "22:00 - 0:00" instead of "22:00, ends tomorrow at 0:00" (#768)
- **Countdowns in Narrow Places** - In narrow grid blocks a countdown could break a time that fit onto two lines, push the time out altogether, or start a line with its dot; in column view countdowns split as "to-morrow", and beside the ALL DAY pill the pill shrank to "A…"; on a narrow list card a long countdown was cut off at the card's edge
- **12-Hour Times Split From AM and PM** - On narrow cards "12:30" and "PM" could land on different lines
- **Grid Words Broke Where They Fit** - In narrow grid blocks, descriptions and locations broke inside words that would have fit ("Brin" / "g"), and a Thai, Hebrew or Arabic title dropped below its calendar label, leaving the label alone on the first line
- **A Labeled Grid Title Sat on the Bar** - In grid view, the title of an event with a calendar label touched the progress bar or line below it. It now keeps a small gap there where the block has room

### Toolbar & Keyboard

- **The Filter Menu Closed by Itself** - It closed when something else on the dashboard scrolled, and in Firefox sometimes the moment it opened. In Safari, opening it with the mouse also drew a focus ring around the first calendar
- **Calendars You Showed Again Went Back Into Hiding** - After Reset, or showing hidden calendars again in one tab, the next filter press in another open tab hid them again, and so did a reload
- **The Selected Layout Was See-Through** - Under a theme with a see-through card background, the toolbar's selected layout blended into its track. On a card with a tap or hold action, the toolbar's hover also flickered in stripes
- **Reset Stayed Lit for Nothing** - On a narrow card that fell back to the list, Reset stayed lit although pressing it changed nothing on screen
- **A Narrow Grid Gained a Day After a Switch or Reset** - On a narrow card, choosing the grid in the view switcher, pressing Reset, or reloading after choosing it could draw one day more than the card opens with at that width, cutting titles short and running the date headers together. Column view with `min_days_to_show` did the same. They no longer add that day
- **A Silent Stop for Screen Readers** - A card with a `tap_action` and the toolbar or event details took keyboard focus without saying it could be pressed or what pressing it did. It now offers its tap as a named button, first in Tab order and drawing the card's focus ring
- **The Editor's Search Missed Calendars by Name** - Searching the visual editor for a calendar by the name its panel shows hid that panel and the Calendars picker

## Related Issues

- [#604](https://github.com/alexpfau/calendar-card-pro/issues/604) - Event details & editing by @alexpfau. The card's own popover, links (issue 306), maps (issue 614), an event's fields in an action (issue 692), tap and draw to add, and drag to move complete it; attendees cannot be, because Home Assistant's calendar events carry none
- [#306](https://github.com/alexpfau/calendar-card-pro/issues/306) - Turn a URL in an event's location or description into a link by @CloCkWeRX — answered by `open_links` in rows and by the popover
- [#614](https://github.com/alexpfau/calendar-card-pro/issues/614) - Open a location in Google Maps by @DJKatastrof, with @LeonCB suggesting Home Assistant's own map — answered by the popover's map and pin. A row's location text is not a link unless it is a web address; an event `url` action with `{location}` opens Google Maps in one tap
- [#692](https://github.com/alexpfau/calendar-card-pro/issues/692) - Pass the tapped event's fields to a tap action by @alexpfau, first asked for by @MadsBGr
- [#699](https://github.com/alexpfau/calendar-card-pro/issues/699) - Swipe to page by @alexpfau, which @lenaxia's time-grid proposal had first
- [#706](https://github.com/alexpfau/calendar-card-pro/issues/706) - A display name for each calendar by @duczz
- [#718](https://github.com/alexpfau/calendar-card-pro/issues/718) - Your own toolbar buttons by @alexpfau
- [#742](https://github.com/alexpfau/calendar-card-pro/issues/742) - v5.0.0 crashes the Shelly Wall Display on Android 7 by @twomore, who sent the logs, confirmed the fix on the panel and spotted the light-yellow Now color that led to the Oklab change
- [#746](https://github.com/alexpfau/calendar-card-pro/issues/746) - v5.0.0 times out headless Chromium screenshots by @MarioKuester, the same cause as #742
- [#768](https://github.com/alexpfau/calendar-card-pro/issues/768) - Show the end time of an event that runs into the next day by @jangerlach — answered in grid view by the end and its "(+1)" on the event's first block
- [#37](https://github.com/alexpfau/calendar-card-pro/issues/37) - Time and title on the same line by @perolamlarsson, and [#243](https://github.com/alexpfau/calendar-card-pro/issues/243) by @voyagers21 — answered by `time_position: title`, which puts the time after the title
- [#259](https://github.com/alexpfau/calendar-card-pro/issues/259) - Right-to-left event alignment by @dmatik, whose follow-up about the gap beside the time icon the right-to-left fixes answer
- [#339](https://github.com/alexpfau/calendar-card-pro/issues/339) - The time-grid proposal by @lenaxia. Swipe and the event popover ship here; the one-day step, scrolling to the current time and copying a location do not, so it **stays open**

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v5.0.1...v5.1.0

---

# Calendar Card Pro v5.0.1

**Calendar Card Pro works again on iPhones and iPads that run iOS 15 and 16.** Since v5.0.0, a dashboard with the card could take down the whole Home Assistant app on iOS and iPadOS 16, not just the card, and on iOS 15 the card did not load at all. Both are fixed, the [installation guide](https://calendar-card-pro.alexpfau.com/guide/installation#browser-support) now says which iPhones and iPads can run the card, and the card speaks Serbian.

## 🎉 New Features

### 🌍 Serbian

- **Serbian, in Cyrillic and Latin Script** - A Home Assistant set to Serbian now gets the card in Serbian, in whichever script it uses: Cyrillic (`sr`) or Latin (`sr-Latn`). Dates read day first with a dot, as in German, and relative times and weather conditions follow the same script. The visual editor stays in English for now. (Thanks @cpmarexel2f, #729)

## 🐛 Bug Fixes

### Compatibility

- **The Dashboard Crashed on iOS and iPadOS 16** - Opening a dashboard with the card made the Home Assistant app reload in a loop or show "Connection lost", and Safari on the same device failed the same way. The color formulas v5 uses for the today highlight, the all-day badges and accent-colored text crash Safari from 16.4, and Safari 17 runs the same code. Those versions now get the simpler color mix the card already carried for older browsers; Safari 18 and later, Chrome and Firefox keep the full colors. All-day badges could crash Safari 16 the same way since v4.1.0, once `allday_badge` was on.
- **The Card Did Not Load on iOS and iPadOS 15** - Safari before 16.4 could not read one of the card's regular expressions, so the whole card failed to load, in every view. It is now written in a form those versions understand, and titles still split exactly as before. (Thanks @double-u-dee for tracing it, #735)

## Related Issues

- [#731](https://github.com/alexpfau/calendar-card-pro/issues/731) - v5.0.0 crashes the Home Assistant iOS app on iPadOS 16 by @MaxGrmm, with app logs and testing on the iPad by @KHV8, also reported by @unveroleone
- [#735](https://github.com/alexpfau/calendar-card-pro/issues/735) - v5.0.0 does not load on iOS/iPadOS 15 by @double-u-dee, who traced the cause, suggested the fix and tested it on an iPad Air 2

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v5.0.0...v5.0.1

---

# Calendar Card Pro v5.0.0

![Calendar Card Pro v5 — lists, columns, and now hour by hour](https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/header_grid_view.png)

**This one changes what Calendar Card Pro is.** 🎉 v5 brings grid view to your calendar and makes the card something you can act on, and with that it answers more than twenty feature requests, some of them open since March 2025. A lot of work went into it, and I wanted it to be truly polished on release day rather than soon after. Thank you to everyone who asked, waited, tested and contributed along the way.

Grid view draws days as columns and events as blocks positioned and sized by their start time and duration, with an all-day band and a current-time line. The card is also no longer only something to look at: add an event, tap one to read, change or delete it in Home Assistant's own dialogs, and page through the dates or switch between list, columns and grid from a toolbar on the card. The visual editor lets you choose which layout to configure without changing the card's displayed layout.

🎬 Smart-Live has the exclusive first video review of v5, in German: [Calendar Card Pro 5: Endlich ZEITRASTER für deinen Familienkalender in Home Assistant](https://youtu.be/ptXdis8WHXo)

A few defaults change whichever layout you use, so they come first. 👇

## ⚠️ Breaking Changes

- **Today Sits on a Tile** - Today's day number now sits on a soft tile tinted with the today color (`today_indicator: tile`), where v4 drew no indicator unless you chose one. A card whose editor was set to **None** stored nothing, so it gets the tile as well. In column and grid view every day's number keeps room for the tile, so those headers grow slightly. `today_indicator: false` brings back the plain number. See [Today Indicator](https://calendar-card-pro.alexpfau.com/features/layout-appearance#today-indicator)
- **The Accent Follows Your Theme** - `accent_color` and `today_indicator_color` now default to your theme's primary color instead of a fixed `#03a9f4`, and the week-number pill and week separator take that color at 31%. On Home Assistant's default theme that is `#009ac7`, a touch deeper. On a theme whose primary color is orange or green, every calendar without an `accent_color` of its own turns orange or green too. To keep the old blue, set `accent_color: '#03a9f4'` and `today_indicator_color: '#03a9f4'`, and `week_number_background_color` and `week_separator_color` to `'#03a9f450'`. See [Visual Styling & Colors](https://calendar-card-pro.alexpfau.com/features/layout-appearance#visual-styling-colors)
- **An Event Under Way Is Marked** - In list and column view, a running event's clock fills in, "Now ·" goes before its time, and its time turns green. It is on by default; `show_now_indicator: false` turns it off. See [The Now Indicator](https://calendar-card-pro.alexpfau.com/features/event-content#the-now-indicator)
- **The Accent Bar Is an Element, Not a Border** - The colored stripe beside each event was the inline-start border of `.event`. It is now `.event-accent-bar`, an element of its own inside the event's start padding, so a card-mod rule that sets `border-left` or `border-inline-start` on `.event` no longer reaches it, `border-left: none` no longer hides it, and a rule that sets `padding` on `.event` can run the text under it. `vertical_line_width: 0px` hides it, and card-mod can style `.event-accent-bar`. See [Theming & Card-Mod](https://calendar-card-pro.alexpfau.com/features/theming)

## 🎉 New Features

### 🗓️ Grid View

Set `view: grid` and the card stops being a list. Days become columns against a shared hour axis, and an event is drawn where it starts and as tall as it lasts, so a morning stacked with meetings looks different from an empty one at a glance. An event that starts inside a longer one is drawn on top of it, the way your calendar app draws a day, and when more events start together than will fit side by side, the rest collapse into a counted `+N` block.

- **Events sized and placed by their real time** - A block's position and height come from the event's own start and end, which is what makes the shape of a day readable at a glance. Multi-day timed events are drawn in each day they touch (#300, #206)
- **Overlaps drawn the way your calendar app draws them** - A meeting during the school run or a flight during a trip is drawn on top of the longer event, slightly indented, instead of both shrinking to half a column for the whole day. Events that start together sit side by side. The longer event's text keeps to the part nothing covers, so it is never printed underneath the event drawn over it, and the card measures how tall an hour is drawn so the longer event keeps room for its title. Prefer counting parallel lanes? `overlap_layout: columns` draws every overlap side by side (#624)
- **A line across today at the current time** - `show_now_line` draws it, in the card's `now_color`, the same color list and column view give an event under way. Only today's column carries it, and only while the current time is inside the visible hours — a line clamped to an edge would say something false. It runs across the events in its way rather than hiding behind them, and under their text rather than through it (#325)
- **An all-day band above the axis** - All-day events sit between the day headers and the grid, spanning their included dates, while timed multi-day events stay on the hour axis. `allday_band_max_rows` caps how tall the band may grow
- **The axis is yours to set** - `start_time` and `end_time` choose the hours drawn, `hour_height` how tall an hour is, `slot_minutes` how finely it is ruled, `axis_label_minutes` how often it is labeled, and `axis_width` how wide the hour gutter sits. `show_axis_labels` turns the labels off entirely
- **It gives way gracefully when narrow** - `min_day_width` sets how narrow a day column may get before the grid sheds one, `min_days_to_show` the fewest it will shrink to, and `min_days_fallback` what happens when even that will not fit — fall back to the list, or cramp
- **Blocks reveal more as they grow** - A short block keeps its title and every calendar label, shrinking the type a step at a time rather than dropping anything. Give it more height and it adds the time, then progress, location, description and weather — so a half-hour meeting stays readable while an afternoon workshop shows what it is for
- **Grid defaults you can edit directly** - Grid starts with filled event blocks, empty days and past events kept, locations left out of the blocks, a hairline between day columns, and a full-width progress bar. The Grid workspace shows each option's effective value and where it comes from, and untouched defaults stay out of YAML

Every option grid view adds lives under `time_grid:`, and that block is also where you override any presentation option for grid alone. See [Grid View](https://calendar-card-pro.alexpfau.com/features/grid-view).

### ✨ Ruling the Axis & Banners That Show Where They Stop

- **Lines you can set family by family** - Grid starts with one rule per hour and a narrow gutter between days. Choose 15-, 20-, or 30-minute ruling with `slot_minutes` and set the label cadence separately with `axis_label_minutes`. Each family of lines has its own width and color — `day_separator_*` between columns, `day_header_separator_*` below the date row, `allday_band_line_*` below the all-day band, and `hour_line_*` across the axis — all starting from the theme's divider gray
- **All-day banners with shaped ends** - A banner has rounded ends where its event begins or finishes, and squared ends with continuation marks where it runs past the visible span, so you can tell at a glance whether a holiday started before the week you are looking at. Banners use their fill instead of an accent bar; timed blocks keep the bar

See [Ruling the Axis](https://calendar-card-pro.alexpfau.com/features/grid-view#ruling-the-axis).

### 🎛️ Configure the View You Mean

**Card Displays** chooses the card's starting layout. **Editing Settings For** chooses **All Layouts**, **List**, **Columns**, or **Grid**, independently of what the card displays — so you can set a layout up without switching the card to it. The workspace itself is not saved in YAML.

- **Edit the value the layout uses** - All Layouts writes the shared top level; List, Columns, and Grid show their effective values and write to `list:`, `column:`, and `time_grid:`. Helper text distinguishes inherited values, layout defaults, and explicit overrides, and Reset removes one view's override without touching another
- **See only relevant controls** - Each workspace withholds the options its renderer cannot use, including per-calendar ones, so you are never offered a setting that would do nothing. Search and Customized Only stay within that workspace
- **Keep your choices when switching to Grid** - Moving a card to Grid copies the shared choices you authored into the Grid overrides that would otherwise diverge, with one notice naming what it kept. Existing Grid overrides win
- **Keep default configurations short** - A fresh Grid card needs no `time_grid:` block at all. Untouched defaults are neither saved nor counted as customizations

Older cards whose shared and List values are ambiguous get a one-time choice: keep the existing List appearance, or keep those values as shared. Unambiguous cards adopt the v5 format on their first real edit, and YAML-only cards keep working without the `config_version: 5` marker. See [the visual editor guide](https://calendar-card-pro.alexpfau.com/features/editor).

### 👆 Add, Open, Change & Delete Events

A grid block is only as tall as its event lasts, so no layout makes a half-hour meeting hold its description. Now a tap opens the whole event, and the card can add one too, through the dialogs Home Assistant's own Calendar panel uses.

- **Add an event from the card** - A button in the card's header, which `toolbar: { show: true }` puts there, opens Home Assistant's new-event dialog with one of the card's calendars already chosen and today's date, or the first of the dates the card covers when today is not among them, and once you save, the new event appears on every card on the page that can show it. It appears only when one of the card's calendars accepts new events and is not failing to load (#45, Thanks @GContaldi, #663)
- **Tap an event for its details** - `event_tap_action: { action: details }` opens Home Assistant's event dialog for the event you tapped, in list, column and grid view, all-day banners included, with its full description, location and how it repeats. Any other tap still runs `tap_action`, and a hold anywhere runs `hold_action` (#241, Thanks @GContaldi, #668)
- **Change or delete it there** - The dialog offers Edit and Delete wherever the calendar's integration allows them. `allow_event_edit: false` and `allow_event_delete: false` take them away, on a wall tablet for instance; they never add what a calendar cannot do. Neither is offered on a merged duplicate or on a calendar that is failing to load (#298, Thanks @GContaldi, #668)
- **Setting the card up writes nothing** - In the editor's preview and in dashboard edit mode, the add button and event taps do nothing, so configuring a card never opens a dialog or changes a calendar

See [Tapping an Event](https://calendar-card-pro.alexpfau.com/features/actions#tapping-an-event) and [Add Event Button](https://calendar-card-pro.alexpfau.com/features/actions#add-event-button).

### 🧰 A Toolbar to Page Through Dates, Switch Layouts & Hide Calendars

- **The card's own controls, in its header** - `toolbar: { show: true }` adds two rows above the events: first the actions, with the calendar filter and the add button at the start, the view switcher in the middle and refresh at the end, then the month on screen, its name in bold, with the arrows at its end. Every control is on except reset, and each can be turned off. The card's title becomes a small label over the month, which takes `title_font_size` and `title_color` in its place; a card-mod rule written `.header-container h1.card-header` still reaches the title. A card that leaves the toolbar off looks as it always has
- **Switch between List, Columns and Grid on the card** - The toolbar's view switcher lets a wall tablet change layout without the editor. Each device remembers its own choice until the card is edited, and `view` stays the layout the card opens with. A layout too wide for the card is dimmed, and switching never reloads events
- **A different number of days in each layout** - `days_to_show` can be set in `list:`, `column:` or `time_grid:`, so a card can look two weeks ahead as a list and show this week on the grid. Every layout starts on the same day, and the card loads the longest of them once, so switching still never reloads. See [Showing a Different Number of Days in Each Layout](https://calendar-card-pro.alexpfau.com/features/layouts#showing-a-different-number-of-days-in-each-layout)
- **Page through the dates** - Arrows at the end of the month's row move by as many days as the card shows, and the house between them goes back to the days the card opens with. The month opens the browser's date picker; it names the month the first day on screen falls in, and the exact dates are its tooltip and what a screen reader hears. Away from its own days the card shows events that have ended, so last week can be looked back on, and a reload or an edit brings it home. Pages are kept in memory while the dashboard is open, never in the browser's storage (#185)
- **Show and hide calendars** - The calendar filter is a button that opens a checkbox for each calendar. `toolbar: { legend: chips }` shows a chip for each calendar in the month's row instead, tinted in its color, so the chips are also the key to the colors below, and falls back to the button where they do not all fit. A press hides that calendar's events on this device until the card is edited, and nothing is fetched to do it. With `filter_duplicates`, an event two calendars share stays, drawn from the calendar still shown. `legend: false` takes the filter away (#608)
- **Refresh when you want** - The toolbar's refresh button loads the events again now, then shows a green check for a moment, or a red alert where a calendar could not be loaded, so a press shows it worked however fast the network. `refresh` is also a card action, for a tap or a hold (#245)
- **Back to how the card is set up** - For a screen several people share, `toolbar: { reset: true }` adds a button that undoes, in one press, everything chosen on this device: the page, the layout, the hidden calendars and an expanded compact card. It appears only while there is something to undo, without moving anything around it, so a glance at a shared wall tablet says whether someone left it on a choice of their own. The card never goes back by itself

See [Header Toolbar](https://calendar-card-pro.alexpfau.com/features/header-toolbar), [Showing & Hiding Calendars](https://calendar-card-pro.alexpfau.com/features/header-toolbar#showing-hiding-calendars), [Refreshing the Events](https://calendar-card-pro.alexpfau.com/features/header-toolbar#refreshing-the-events) and [Resetting the Card](https://calendar-card-pro.alexpfau.com/features/header-toolbar#resetting-the-card).

### 📍 Today & Now at a Glance

- **The date tile** - Today's day number sits on a soft tile in your theme's color, a little wider than tall with the rounded corners of an app icon and the digits centered more evenly, so on a two-day card today's events are the ones under the tile. It is the new default, `today_indicator: tile`, and `today_indicator_color` tints it (#615)
- **The Now indicator** - An event under way gets a filled clock and "Now ·" in front of its time, in green, in list and column view, and the mark comes and goes on time without waiting for Home Assistant. `now_color` changes the green, here and on grid view's now line, and `show_now_indicator: false` turns it off. "Now" comes from your browser, in the card's language
- **Today, even when it is empty** - `show_empty_today` keeps today's row, reading "No events", while the other empty days stay hidden, so a glance tells you today is free (#670, Thanks @vincentullmann, #669)

See [Today Indicator](https://calendar-card-pro.alexpfau.com/features/layout-appearance#today-indicator), [The Now Indicator](https://calendar-card-pro.alexpfau.com/features/event-content#the-now-indicator) and [Showing Today When It Is Empty](https://calendar-card-pro.alexpfau.com/features/event-content#showing-today-when-it-is-empty).

### 🎨 Your Theme's Accent & a Rounded Accent Bar

- **The card takes its accent from your theme** - A calendar without a color of its own, the today tile, the week-number pills and the week separators all follow your theme's primary color, so a custom theme no longer gets a fixed blue it did not ask for. So do the washes on an event and on a toolbar control under the pointer or pressed, as the card's own hover always has; an event with a background tint keeps its faint wash of its text color
- **A rounded accent bar beside every event** - The colored bar beside an event has rounded ends in every view. Untinted, a day's touching events share one line that changes color where one calendar's event meets another's, so a busy day in one calendar still reads as one block. With `event_background_opacity` above 0, each event's bar sits inside its own tinted box, clear of the rounded corners. `vertical_line_width` sets how wide it is

See [Visual Styling & Colors](https://calendar-card-pro.alexpfau.com/features/layout-appearance#visual-styling-colors).

### ↕️ Room Between Events

- **`event_gap`** - Back-to-back events from one calendar read as one long event when they touch. `event_gap` holds each event of a day apart from the next in list and column view, with its own accent bar and, under a background tint, its own rounded corners. `0px`, the default, keeps a day's events together in one block, and the option can differ per view (#653)

See [Gaps Between Events](https://calendar-card-pro.alexpfau.com/features/layout-appearance#gaps-between-events).

### 🖍️ Event Text in Calendar Colors

- **`accent`, in any of five color options** - Write `accent` into `event_color`, `time_color`, `location_color`, `description_color` or `progress_bar_color` and that field follows the calendar its event came from, so a glance at a busy day tells you whose it is. The five stay independent, so `time_color: accent` tints only the time. Grid starts all five at `accent`; list and column accept it but leave it off. The text is the accent mixed toward the theme's own text color, so it stays readable on a tinted block

See [Event Text in Calendar Colors](https://calendar-card-pro.alexpfau.com/features/event-content#event-text-in-calendar-colors).

### ↔️ Scrolling Long Titles

- **`scroll_long_titles`** - A title too wide for its space is kept to one line and scrolled sideways — when, and only when, it actually overflows — so the end of a long meeting subject can be read instead of wrapping the row taller or being lost. Visible titles travel at one steady pace and set off together, rather than each running as its own ticker. It respects the system reduce-motion setting, stops while the card is off-screen, and replaces `title_max_lines` while it is on. Off by default, settable per view (#374)

See [Scrolling Long Titles](https://calendar-card-pro.alexpfau.com/features/event-content#scrolling-long-titles).

### 🌍 Weekends, Wherever You Are

- **Weekend shading in grid view** - `time_grid: { weekend_background_color: … }` tints the weekend columns, so the shape of a week is visible before you read a single date. Any CSS color works and `transparent` turns it off; the default is a mix of the theme's own text color, which darkens a light theme and lightens a dark one. Grid only, because a grid column stands the same height whatever is in it and a column-view column does not
- **The card now asks Home Assistant which days you rest** - It used to answer Saturday and Sunday for everybody, which is wrong in Israel and much of the Arab world (Friday and Saturday), in Iran (Friday alone) and in India (Sunday alone). The country set in Home Assistant now decides, whatever language it runs in, and the language stands in only when no country is set. The answer reaches the shading above, the `weekend_*` date colors and the per-calendar `days_of_week` filter alike. **Where the weekend is not Saturday and Sunday, an existing `days_of_week` filter may show different events after upgrading**; a Saturday–Sunday home with its country set sees no change (#621)

See [Shading the Weekend](https://calendar-card-pro.alexpfau.com/features/grid-view#shading-the-weekend) and [Showing a Calendar on Weekdays Only](https://calendar-card-pro.alexpfau.com/features/filtering#showing-a-calendar-on-weekdays-only).

### 🌘 How Faded a Finished Event Looks

- **`past_event_opacity`** - A finished event has always been drawn at 60% strength, and that number was fixed. This takes anything from 0 to 100, so a calendar kept as a log can stop looking uniformly grayed out. `100` removes the dimming entirely; `0` makes the contents transparent while keeping the row, its actions and its accessible name. Settable per view, and only the contents dim — backgrounds, accent stripes and date headers are untouched (#176)

See [Past Events Display](https://calendar-card-pro.alexpfau.com/features/event-content#past-events-display).

### 📆 Per-Calendar Splitting in Column View

- **`split_multiday_events`, per calendar, now applies in Column** - It takes precedence over that view's card-wide choice, so one calendar can keep a multi-day event as a single entry while another splits it across days. **A Column card that already sets `split_multiday_events: false` on a calendar now follows it**, so that calendar's multi-day events show once instead of in every column they cover. Grid derives its own daily coverage and does not use it

See [per-calendar options](https://calendar-card-pro.alexpfau.com/features/core-settings#available-options-for-entity-configuration-objects).

### 🌙 Night Icons That Follow the Forecast

- **Weather beside an event shows the sky where the forecast is** - A sunny hour was drawn as a moon whenever your own clock read between 18:00 and 06:00, so an afternoon game abroad sat under a night sky. Where the weather integration marks each hour as day or night, as Home Assistant's `is_daytime` does, the icon now follows that instead. Forecasts without it keep the 18:00 to 06:00 rule, and weather from the daily forecast, which stands for the whole day, keeps its day icon (#603)

See [Weather Display Positions](https://calendar-card-pro.alexpfau.com/features/weather#weather-display-positions).

### ⚡ Your Events, the Moment the Dashboard Opens

Open a dashboard and the card draws the events it last loaded straight away, instead of _Loading calendar events..._, then checks with Home Assistant in the background and swaps in anything new. It draws cached events up to 24 hours old, so a phone opening Home Assistant after a night away is not left waiting either.

- **`refresh_on_navigate` does what it says** - With it on, which is the default, the card refetches in the background whenever it appears: on a page load, on opening a dashboard, on returning to its view. It skips that when its data is under 5 seconds old. Turn it off and the cached events stand until `refresh_interval` is up. It used to act only in a browser tab that had started with a manual reload
- **All calendars at once** - Every calendar is requested in parallel, so a load takes as long as the slowest calendar rather than the sum of all of them, and one slow calendar no longer holds back the ones listed after it. Seven calendars answering in 150 ms each drew their first event after about a second; now it is about 160 ms
- **A calendar that fails is named** - A line at the bottom of the card reads "Couldn't load: Ben", using the calendar's name in Home Assistant, or its entity id when Home Assistant does not know it. That calendar's last loaded events stay on the card for up to 24 hours, and it is tried again after 1 minute, then 2, 4, 8 and so on up to `refresh_interval`, with every card showing it sharing one retry. When nothing loads at all, the line replaces "Error: Calendar entity not found or improperly configured", which the card also showed when a calendar that exists was merely down

See [Performance & Caching](https://calendar-card-pro.alexpfau.com/features/performance).

### 🌐 Korean

The card now speaks Korean (`ko`), its 36th language: dates, relative times and every message in full, and the visual editor in part, with English filling in the rest string by string (Thanks @onesounds, #662).

### 📚 Example Stories

Starting from a blank card means knowing the options before you know what you want. The documentation now opens on six complete cards instead, each built for a real place in a home and the question it answers there. Every story shows the card, gives you its YAML to copy and says what each part adds, so you can start from the closest one and adapt it.

- **Family Hub** - The whole family's week on a wall tablet, in grid view with the toolbar, a chip for each calendar and everyone's face in front of their events, and the same card on a phone
- **Family Agenda** - The next three days from calendars that mix several kinds of event: whose birthday it is, whether the trash goes out, who is out tonight and who is busy, without showing what the work meetings are about
- **Now & Next** - What is on now and what comes next, in a small tile that opens up on a tap
- **Today & Tomorrow** - Where the day stands, hour by hour, on a phone, a dashboard section or a portrait tablet
- **Birthdays & Holidays** - Two months ahead, with each birthday's age and when the next school break starts and ends
- **Bin Day** - Which bin goes out tonight, each one's next pickup only, in half a dashboard section

See [Example Stories](https://calendar-card-pro.alexpfau.com/reference/examples).

## 🐛 Bug Fixes

These fixes address behavior present in v4.2, including the shared processing and lifecycle paths the new Grid view uses.

### Tap & Hold

- **The visual editor stopped offering the expand action** - `tap_action: expand` kept working in YAML, but the dropdown has listed only Home Assistant's own actions since v4.0, so there was no way to choose it in the UI. It is back at the top of both lists, named in every editor language
- **Every default card fired an action on every tap** - `tap_action` and `hold_action` both default to `none`, but the card dispatched the action to Home Assistant anyway, on every tap, Enter and Space, in every view. Harmless in effect, since `none` asks Home Assistant to do nothing, but it should never have been sent
- **A card with no actions still looked and focused like a button** - The default card showed a hand cursor and ripple and accepted keyboard focus even though neither tap nor hold could do anything. Those affordances now appear only when an action is configured
- **A second finger could steal a press and strand its hold disc** - Adding another touch transferred the active gesture to that finger, so releasing it could trigger an action started with the first — and an indicator already drawn could stay on the dashboard until the page was reloaded
- **Sliding off the card canceled a hold you were still making** - The press continued, but the gesture ended the moment the pointer crossed the card's edge
- **Right and middle mouse buttons could run the card's actions** - Only the primary button should. A right or middle click ran the tap action, and holding one down ran the hold action
- **A card-wide `home-assistant` accent hid the keyboard focus ring** - With `accent_color: home-assistant` set for the whole card, the ring a keyboard draws around the card had no color and did not show. Where the card needs a color of its own, it now takes your theme's primary color, as a calendar without one does

### Cards That Leave the Screen

Switching dashboard tabs disconnects a card without destroying it, and some of its work could outlive that:

- **A card off screen could start itself again** - Disconnecting stopped the refresh timer and the title template, but a configuration change or a queued repaint arriving afterwards restarted them on the detached card, with nothing left to stop them
- **Old weather could reappear after changing the weather entity** - A forecast from the previous subscription could arrive late and replace the new one, or return after the card had deliberately blanked it

### Layout

- **Calendar pictures and icons sat below their title text** - Labels and adjacent titles now align vertically at their centers, including merged labels
- **Limiting title lines put the label on a row of its own** - List and Column now clamp the label and title together, keeping them inline when there is room instead of always moving the title below its label
- **Limiting the weather line split it in two** - In column view, setting `weather → event → max_lines` pushed the condition onto a line of its own, so a row meant to read `28° · Cloudy` showed `28°` above `· Cloudy` at any width. The condition now stays beside the temperature
- **An empty card could stay visible after its last event expired** - The events disappeared, but `hide_when_empty` reused an earlier count until the next calendar fetch. It now follows the current clock on every repaint, including all-day expiry and a date window moving past yesterday
- **Expanding a compact card, then switching layouts, filled the window** - After expanding, a card switched to column view could ignore `show_empty_days: false` and render every empty day in the window
- **An empty day's text could be styled per view but its color could not** - `empty_day_text` accepted a `column:` override and `empty_day_color` did not, although the card honors both in exactly list and column view. Setting the color inside a `column:` block silently did nothing; it now applies, so a placeholder can be toned down in columns without changing the list
- **A finished day's "no events" notice stayed bright** - With past events shown, an empty-day placeholder was drawn at full strength however old its date was, so a finished Monday's notice sat undimmed beside the finished meetings around it. It is now judged past on its own local date and fades with everything else, while today's stays bright all day
- **A Sunday-start week broke before Monday** - With `first_day_of_week: sunday` and week numbers left off, the week rule was drawn between Sunday and Monday rather than before Sunday, on exactly the cards where the rule is the only marker of the week. It now marks the start of the week you chose, as it already did when `show_week_numbers` was set (#621)
- **Icon and font sizes could blow the layout up** - `today_indicator_size: 6 px`, with a space before the unit, drew today's dot hundreds of pixels wide, and other icon sizes blew up the same way; `day_font_size: 26 px` gave the date column half the card, and even a valid `150%` or `large` could squeeze the events aside or hide the progress bar. The space is now closed up, an unusable size falls back to its default, and any valid font size works. A `vertical_line_width` written that way, or with a misspelled unit, no longer loses the accent stripe (#620)
- **Right-to-left text ran into the accent stripe** - With Home Assistant in Hebrew or another right-to-left language, an event's text sat flush against its stripe in list and column view, because the space for the text was kept on the left while the stripe moved to the right. The text now keeps the same distance from the bar on either side
- **A narrow column card could leave today out** - With `min_days_to_show` letting column view drop days to fit, the card kept the start of the range, so a week starting on Monday, three columns wide on a Thursday, showed Monday to Wednesday and never today. The columns now start at today and reach back to earlier days only when the range ends sooner, and they move on at midnight
- **A relative font size drew titles and countdowns at the wrong size** - In list and column view, a size written in `em`, as a percentage, or as `larger` or `smaller` was applied twice, so `event_font_size: 1.5em` drew event titles at 2.25 times the card's text rather than 1.5, and `smaller` shrank them twice over. A relative `time_font_size` did the same to the countdown, and in column view a relative `weather → event → font_size` did it to the weather text. Pixel sizes, which every default uses, were never affected

### Events & Language

- **The empty-day message promised something it could not keep** - The default read "No upcoming events" on every empty day, including days already behind you, which are not waiting for anything. It now reads "No events" in every language the card speaks, several of which were carrying the same promise in their own words. A custom `empty_day_text` is untouched
- **A filtered duplicate could hide an event that still qualified** - When the first calendar excluded a date or had already expired an all-day event, duplicate filtering also discarded eligible copies from later calendars. It now chooses among eligible copies, with shared labels and colors reflecting those contributors
- **Midnight could add a day the event did not cover** - A split List or Column event spanning several days could gain an extra `00:00–00:00` row. An exact midnight end now stays exclusive on every segment
- **A reminder showed its time twice** - An event that starts and ends at the same moment, which is how reminders and other events with no duration arrive, read `9:41 - 9:41` whenever end times were shown, as they are by default. It now reads `9:41`, and so does an event shorter than a minute that never leaves the minute it starts in (#625)
- **An anniversary could gain a year halfway through** - Split List and Column events crossing New Year now keep their original occurrence year on every row, rather than increasing the count on January 1
- **An event with non-text fields could break valid calendars** - An event whose title or dates arrived as something other than text threw during processing, and the valid events beside it went with it. An impossible all-day date such as June 31 was quietly moved to the next day. Both are now rejected individually and reported in the log
- **An event with a missing or backwards end** - A timed event that ended before it started read `12:00 - 11:00`, and one that arrived with no end vanished with nothing on screen or in the log. Both now show at their start time, the way a reminder does. An all-day event whose end is not after its start is no longer shown in list view, which already left it out of column view
- **Calendar pictures had no text alternative** - A screen reader met an unnamed image in front of the title. A person's picture (`label: person.anna`) now carries the person's name from Home Assistant, and any other picture is marked as decoration, like icon and emoji labels
- **Language changes waited for another update** - Changing the card language or Home Assistant's language now updates the rendered dates and event text in the first repaint
- **A timed event ending tomorrow read "until ends tomorrow"** - Left unsplit, an event from 22:30 to 0:30 the next day read "22:30 until ends tomorrow at 0:30", and the same in other languages ("22:30 bis endet morgen um 0:30"). It now reads "22:30, ends tomorrow at 0:30", the way an all-day event reads "All day, ends tomorrow"
- **A split event's progress bar started again at midnight and skipped the days between** - With `split_multiday_events` on, the first and last day of a running timed event each measured their own part of the day, so the bar emptied at midnight, and the days in between, shown as all-day, had no bar at all. Today's row now carries the bar on every day of the event and fills it over the whole event

### Loading & Refreshing

- **The card refreshed at twice its `refresh_interval`** - Every second scheduled refresh was skipped, so the default 30 minutes behaved as an hour. Refreshes now follow the age of the data on screen
- **A calendar that never answered stopped the card refreshing** - Every later refresh waited on the request still open for it, until the page was reloaded. A calendar now has 30 seconds to answer before it counts as failed
- **A reload could hide a calendar that had failed** - An incomplete result was cached as if it were whole, so for the rest of the refresh interval the card showed the remaining calendars and logged nothing at all

### Visual Editor

- **Searching for an option's YAML name missed some controls** - The editor's search finds a control by the option name used in the configuration reference, but not where the control is named differently from the option it writes: `time_24h`, `show_week_numbers`, `remove_location_country` and `entities` found nothing. Every option name now finds the control that writes it

## Related Issues

- [#300](https://github.com/alexpfau/calendar-card-pro/issues/300) - Configurable time-grid ruling, events positioned by start time, and seven day columns on a full-width card by @rozrabiak; Grid completes the time-axis request left open after Column shipped
- [#206](https://github.com/alexpfau/calendar-card-pro/issues/206) - Size an event by its duration by @ak-uma — answered by the block geometry
- [#624](https://github.com/alexpfau/calendar-card-pro/issues/624) - The Google Calendar day @1Cedric1 showed, with overlapping events drawn on top of one another — answered by the default `overlap_layout: cascade`. Already closed as a duplicate of #300, so comment only
- [#325](https://github.com/alexpfau/calendar-card-pro/issues/325) - A "now" line on a time-axis day view by @junkiness — answered by `show_now_line`
- [#339](https://github.com/alexpfau/calendar-card-pro/issues/339) - The original issue/proposal by @lenaxia, whose design and configuration choices informed Grid. This is not a merged pull request or full parity with the proposal; **do not close** it as fully implemented. The event-detail popup ships here too, through `event_tap_action` (#241), and so does paging by the days shown, with a button home, through the toolbar's date navigation (#185); the one-day step, swipe (issue 699), scrolling to the current time and copying a location do not
- [#131](https://github.com/alexpfau/calendar-card-pro/issues/131) - An hourly view with rows that show free time by @sundar2012, closed in 2025 as outside what the card then aimed to be. Grid view answers the chosen hours, the 30- or 60-minute lines, events against those rows and a column per day; a column per calendar is not part of v5. Already closed, so comment only
- [#346](https://github.com/alexpfau/calendar-card-pro/issues/346) - Filter events by time of day by @polklabs. Grid view leaves out timed events wholly outside its hours, so `time_grid: { start_time: '16:00', end_time: '24:00' }` keeps only the afternoon and evening there. List and column view have no such filter, so **do not close** it
- [#374](https://github.com/alexpfau/calendar-card-pro/issues/374) - Optional horizontal auto-scroll for long event titles — answered by `scroll_long_titles`, scoped to the title as the issue proposed
- [#176](https://github.com/alexpfau/calendar-card-pro/issues/176) - Asked for newest-first sorting on a calendar kept as a log by @iKaew, and in the discussion for a way to switch off the 60% dimming on past events. `past_event_opacity` answers the second in full; sorting newest first is untouched, so **do not close** it
- [#621](https://github.com/alexpfau/calendar-card-pro/issues/621) - The week rule ignoring `first_day_of_week: sunday`, reported by @A-Talmor against Asia/Jerusalem. Both halves are answered: the week separator is fixed, and the weekend now follows the country set under Settings → System → Home information, so a home in Israel gets Friday and Saturday rather than Sunday, whatever language Home Assistant runs in
- [#620](https://github.com/alexpfau/calendar-card-pro/issues/620) - The today indicator taking over the column header when `today_indicator_size` was written as `6 px`, reported by @codetalker78
- [#625](https://github.com/alexpfau/calendar-card-pro/issues/625) - Showing the time once for an event that starts and ends at the same time, requested by @KingDando8430. Filed as a feature request, but v4.2 printed the time twice, so it is listed above as a fix
- [#603](https://github.com/alexpfau/calendar-card-pro/issues/603) - Choosing day or night weather icons from the forecast's own `is_daytime`, with the 18:00 to 06:00 rule kept as the fallback, requested by @jonaspinall
- [#185](https://github.com/alexpfau/calendar-card-pro/issues/185) - Page through weeks from the card, with a Today button by @brandher — answered by `toolbar → navigation`: arrows, a button home and a date picker
- [#45](https://github.com/alexpfau/calendar-card-pro/issues/45) - Add an event from the card, using Home Assistant's create-event dialog — answered by the toolbar's add button (Thanks @GContaldi, #663)
- [#318](https://github.com/alexpfau/calendar-card-pro/issues/318) - An add-event button like Home Assistant's own calendar card by @martinsheldon, closed as a duplicate of #45 — answered by the same add button. Already closed, so comment only
- [#241](https://github.com/alexpfau/calendar-card-pro/issues/241) - Tap an event to see its details by @elindse — answered by `event_tap_action: details`. Passing an event's fields to a custom tap action, asked in the discussion, moves to an issue of its own (issue 692)
- [#308](https://github.com/alexpfau/calendar-card-pro/issues/308) - Tap a single event to see, change or delete it, rather than acting on the whole card, by @lexidevs, closed as a duplicate of #241 — answered by `event_tap_action: details` and the dialog's Edit and Delete. Already closed, so comment only
- [#117](https://github.com/alexpfau/calendar-card-pro/issues/117) - A popup with more information for each event by @duczz, closed as a duplicate of #241 — answered by `event_tap_action: details`. Already closed, so comment only
- [#298](https://github.com/alexpfau/calendar-card-pro/issues/298) - Delete an event from the card by @borgqueenx — answered by the event dialog's Delete, wherever the calendar's integration allows it (Thanks @GContaldi, #668)
- [#604](https://github.com/alexpfau/calendar-card-pro/issues/604) - Event details & editing by @alexpfau. Reading, adding, changing and deleting an event are answered; links in locations and descriptions (issue 306) and attendees are not, so **do not close** it
- [#615](https://github.com/alexpfau/calendar-card-pro/issues/615) - A "Today" option in the day header by @EcoHeliGuy — answered by the date tile rather than the word, because "Today" and "Tomorrow" do not fit the list view's date column
- [#619](https://github.com/alexpfau/calendar-card-pro/issues/619) - Making today easy to find in a week view by @codetalker78 — the date tile answers the problem; the separate text styles for past, today and future dates it proposes are not part of v5, so **do not close** it
- [#670](https://github.com/alexpfau/calendar-card-pro/issues/670) - Always show today, even if empty by @vincentullmann — answered by `show_empty_today` (Thanks @vincentullmann, #669)
- [#653](https://github.com/alexpfau/calendar-card-pro/issues/653) - Optional spacing between events in column and list view by @slikrik98 — answered by `event_gap`
- [#608](https://github.com/alexpfau/calendar-card-pro/issues/608) - A calendar legend that hides and shows calendars by @maleyd — answered by `toolbar → legend`
- [#245](https://github.com/alexpfau/calendar-card-pro/issues/245) - Refresh as a tap or hold action by @noxhirsch — answered by the `refresh` card action, and the toolbar's refresh button besides
- [#264](https://github.com/alexpfau/calendar-card-pro/issues/264) - Spacing between events from different calendars on the same day by @Kaulhaaz. `event_gap` gives the spacing it asks for, but not the joined runs of one calendar's events its mock-up shows, so **do not close** it
- [#151](https://github.com/alexpfau/calendar-card-pro/issues/151) - Give a shared event its own color by @Bastian007, which v4.2.0 answered for the accent bar with `duplicate_accent_color`. @dw1562 then asked for the event's text to take that color too — answered by `event_color: accent`, which on a shared event follows `duplicate_accent_color`. Already closed, so comment only

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v4.2.0...v5.0.0

---

# Calendar Card Pro v4.2.0

**Shared events now show every contributing calendar's label and can use a color of their own.** Countdowns follow local calendar dates, and blocklists work alongside allowlists. Existing countdown-enabled cards pick up the new wording automatically; the shared-event color is opt-in.

## 🎉 New Features

### 🧑 Shared Events, Clearly Marked

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_shared_event_color_v4.2.png" alt="One calendar's events in pink and another's in blue, with the events both calendars share drawn in green and showing both calendars' pictures" width="600"><br>

- **See Every Calendar on a Shared Event** - A lunch on two calendars now shows both labels on its single row instead of only the first. With `filter_duplicates: true`, contributing calendars' labels appear in their configured order, and identical resolved labels are drawn once. Nothing changes unless you both filter duplicates and label your calendars. Listing one calendar twice to [map icons by keyword](https://calendar-card-pro.alexpfau.com/features/filtering#mapping-icons-onto-events-by-keyword) still keeps the first block's single icon. See [Labeling & Coloring Shared Events](https://calendar-card-pro.alexpfau.com/features/filtering#labeling-coloring-shared-events) (Thanks @MarkSmurph, @Juergen-sudo and @jbunting, #599)
- **Give Shared Events Their Own Color** - Set `duplicate_accent_color` to mark events shared by two or more **distinct** calendars. It colors the accent line and any background tint or all-day badge that follows the calendar's accent. Any CSS color works, including a theme variable, and both list and column views support it. Leave it unset to keep the first calendar's color. Multiple blocks of one calendar remain untouched. See [Labeling & Coloring Shared Events](https://calendar-card-pro.alexpfau.com/features/filtering#labeling-coloring-shared-events) (Thanks @Bastian007 and @dw1562, #599)

## 🐛 Bug Fixes

### Countdowns

- **Timed Countdowns Skipped a Calendar Day** - Timed events on consecutive dates could read "in 2 days" and "in 4 days" because their start times rounded in opposite directions. Countdowns now use local calendar dates: localized "tomorrow" for the next date, date-based relative wording thereafter, and clock units only for starts later today. Distant dates keep familiar phrases such as "in a month" or "in a year." **This applies automatically to existing countdowns**, including all-day and split multi-day events, with no new option. See [Countdown Display](https://calendar-card-pro.alexpfau.com/features/event-content#countdown-display) (Thanks @BalooDK, #344, #610)

### Event Filtering

- **A Blocklist Was Ignored When an Allowlist Was Set** - A calendar with `allowlist: Cheap` and `blocklist: quarter` still showed the quarter-hourly events. Both filters now apply: an event must match the allowlist _and_ escape the blocklist. An invalid pattern disables only its own filter, so a half-typed allowlist no longer switches off a working blocklist. **Existing combined filters may show fewer events after upgrading**; clearing the blocklist restores the previous result. See [Filtering by Event Name](https://calendar-card-pro.alexpfau.com/features/filtering#filtering-by-event-name) (Thanks @Tazzios, #602, #605)

## Related Issues

- [#151](https://github.com/alexpfau/calendar-card-pro/issues/151) - Give a deduplicated event its own color instead of the first calendar's by @Bastian007, supported by @dw1562, @jbunting, @MarkSmurph and @Juergen-sudo — answered by both features above: the labels name every calendar, and `duplicate_accent_color` gives it the color its title asks for
- [#344](https://github.com/alexpfau/calendar-card-pro/issues/344) - Timed-event countdowns skipping a day, reported by @BalooDK in a follow-up to the original all-day report by @Scooshie — this release answers the timed-event follow-up; the original all-day fix shipped earlier
- [#602](https://github.com/alexpfau/calendar-card-pro/issues/602) - Blocklist not applied when an allowlist is present by @Tazzios, who also pinpointed the line responsible

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v4.1.0...v4.2.0

---

# Calendar Card Pro v4.1.0

**Per-calendar filtering, rewriting and styling, an all-day pill in each calendar's own color, and an editor that can list one calendar twice so each copy answers differently.** A calendar used to be one thing: you added it, and it contributed all of its events, styled one way. This release takes that apart — one shared family calendar can show birthdays as a name and an age, retire bin day at eleven in the morning, and say only _Busy_ for a parent's work, all at the same time. [One Calendar, Many Purposes](https://calendar-card-pro.alexpfau.com/guide/one-calendar-many-purposes) walks through it, building a hallway dashboard out of four calendars and seven blocks; everything below is the parts list.

## 🎉 New Features

### 🏷️ All-Day Events, as a Pill

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_allday_badge_title.png" alt="The all-day pill wrapped around the event title, in each calendar's own color" width="600"><br>

- **`allday_badge`, `allday_badge_style` & `allday_badge_color`** - An all-day event can say so with a rounded pill in its calendar's own color instead of with the words _All day_, the way nearly every calendar app marks one. `allday_badge` says **where** — `title` wraps the event title as Google Calendar and Apple Calendar do, `time` puts it beside the clock — `allday_badge_style` picks one of four shapes from a quiet wash to a solid chip, and `allday_badge_color` says whose color that shape carries: each calendar's own accent, the color the row already uses, or any CSS color you name. Every color is derived by the browser, so a theme variable works exactly like a hex value. Off by default; `allday_badge: title` is the one to try first. See [The All-Day Badge](https://calendar-card-pro.alexpfau.com/features/event-content#the-all-day-badge) (#282)

### 🎨 Follow the Colors and Icons Home Assistant Holds

- **`accent_color: home-assistant`** - Home Assistant stores a color and an icon for each calendar entity, and the card can now follow either, so a calendar looks the same here as it does everywhere else. Set a calendar's [`label`](https://calendar-card-pro.alexpfau.com/features/core-settings#following-the-icon-from-home-assistant) to `home-assistant` for its icon too. Both need the value to exist in Home Assistant first, and most do not yet — Google Calendar is the only integration setting a color, only on first add, and only from 2026.2. Set them by hand under **Settings → Devices & Services → Entities**; anything missing falls back rather than breaking (#314, #188)

### 🧑 A Person's Picture as a Calendar's Label

- **`label: person.anna`** - Point a calendar's label at a person entity and the card shows that person's photo in front of their events — four faces instead of four words on a household dashboard, with a person picker in the visual editor. The picture is read from the person each time the card draws, so replacing a photo in Home Assistant changes it here with nothing to edit. Only `person.` IDs resolve this way; any other picture still works if you paste its address. See [Showing a Person's Picture](https://calendar-card-pro.alexpfau.com/features/core-settings#showing-a-persons-picture) (#215)

### 🗂️ Show All-Day and Timed Events Separately

- **`event_type`** - Takes `all`, `timed` or `all_day`, card-wide or per calendar. Because `timed` and `all_day` are exact complements, listing one calendar twice — once each way, with a different `accent_color` on each — splits it into two colors without drawing anything twice or losing anything. It names the kind of event, not how long one lasts: a dinner running 23:30 to 00:30 is `timed`, however many dates it touches (#132)

### 🗑️ All-Day Events That Clear Partway Through the Day

- **`allday_expires_at`** - A bin emptied this morning no longer sits on the card until midnight. All-day events have no end time, so the card has always retired one at midnight after its last day — right for a birthday, wrong for a council waste feed you cannot edit. This per-calendar option moves that moment earlier within the final day, for that calendar alone. The row goes on the card's next refresh rather than exactly on the minute (#163)

### 📅 A Calendar That Only Shows on Weekdays

- **`days_of_week`** - Takes `weekdays` or `weekends` for one calendar, while every other calendar keeps its weekend. Narrowing the card's date window was never an answer, because the window belongs to the card. It judges the day a row actually lands on rather than the day the event began, so a fortnight's holiday is judged a day at a time — pair it with [`split_multiday_events`](https://calendar-card-pro.alexpfau.com/features/multi-day-events) on a calendar of long events. Column view already splits by default (#225)

### 🎂 Ages on Birthdays, and Counts on Anniversaries

- **A `YEAR=` marker in the description** - Write `YEAR=1976` in a birthday event's description and the card draws **Anna's Birthday (50)**. There is nothing to configure. Because a repeating birthday's occurrences each carry their own year, the age is a subtraction that stays right forever, and the card never needs a full date of birth. The same marker counts anniversaries, and the marker itself is removed before the description is drawn. See [Birthday Ages & Anniversary Counts](https://calendar-card-pro.alexpfau.com/features/event-content#birthday-ages-anniversary-counts) (#124)

### 💬 A Teams Icon on Your Teams Meetings

- **Automatic, and `location_icon` to override it** - Online meetings now show the Teams logo instead of a map pin, in any language Teams writes the location in, and a `teams.microsoft.com` join link is recognized too. Meetings that are actually somewhere keep the pin. **This changes how your card looks the moment you upgrade** if you have Teams meetings on it; `location_icon: mdi:map-marker-outline` puts the pin back. Teams is the only service recognized this way because Material Design Icons has no brand icon for Zoom, Meet or Webex — `location_icon` covers those (#205)

### 🔍 Filter on the Location or the Description

- **`filter_field`** - Points `blocklist` and `allowlist` at an event's `location` or `description` instead of its `title`, which is still the default, so every existing card filters exactly as it did. That answers a Zoom link sitting where a room name should be, and it splits a calendar by _where_ its events are rather than by what they are called. The field is selected, not added: filtering two fields means listing the calendar twice (#186, #205)

### ✏️ Rewrite What an Event Says

- **`replace_pattern`, `replace_with` & `replace_field`** - Rewrite an event's title, location or description as the card draws it, leaving the calendar untouched. Which options you set is the instruction: both replaces the match, `replace_pattern` alone **removes** it so `Birthday of Ben` becomes `Ben`, and `replace_with` alone replaces the **whole field**, which is how a shared calendar shows `Busy` on every entry. Matching is case-insensitive and global, and capture groups work. An age is never appended to a title replaced outright. See [Text Replacement](https://calendar-card-pro.alexpfau.com/features/filtering#text-replacement) (#153, #212, #186)

### 📑 List One Calendar Twice, Without Leaving the Editor

- **Duplicate, on every calendar's panel** - Splitting a calendar in two no longer means dropping into YAML: **Duplicate** gives a calendar a second block carrying the settings it already has. Home Assistant's picker cannot hold the same calendar twice, so it no longer tries — it lists each calendar once and answers only which calendars the card shows, while how many blocks a calendar has is the business of its own panel. Clearing a picker row removes the calendar entirely; **Remove** on a panel drops one block (#533)

### ⚙️ Editor Settings Grouped Under Sub-Headings

- **Event Filtering, then Multi-Day Events, then Event Details** - The panels deciding what the card shows now group their settings under sub-headings, in the order the card itself works in, with Text Replacement beside the filters on the per-calendar panel. Until now the two panels ordered the same settings differently and neither said what a run of settings was for

### 🌍 The New Settings Arrive Translated

- **Nine editor languages, complete on the day this ships** - German, Estonian, Italian, Latvian, Lithuanian, Norwegian Bokmål, Polish, Slovak and Swedish each carry the editor in full, including every string this release adds — so `event_type`, `days_of_week`, `allday_expires_at`, `filter_field`, `location_icon`, the badge treatments, the replacement options and the new sub-headings are all translated rather than left in English. That is eleven editor languages counting US English and British English, and the calendar itself still speaks all 35

### 🔤 A Today Indicator That Can Be Words

- **`today_indicator`** - Now takes any text, so the marker on today can read `KW 34` or `Sprint 12` rather than only a dot, an icon, an emoji or a picture. It half-worked already: the drawability test asked Unicode whether a value contained an emoji, and the ASCII digits qualify, so `Sprint 12` drew as words and `Sprint` drew as a dot. Raise `today_indicator_size` when you use text — it ships at `6px`, right for an emoji and far too small for a word (#573)

## 🐛 Bug Fixes

### Events & Content

- **Finished All-Day Events Stayed on the Card** - With `show_past_events: false` a timed event vanished when it ended and an all-day one never did, because an all-day event has no end _time_ for the card to compare against. Any card whose window reached backwards therefore kept showing all-day events from days that were over — `start_date: 'today-7'`, or `start_of_week` read on a Thursday. All-day events are now past at midnight after their last day, so a finished one goes and today's stays up all day
- **A Description Using `<` and `>` Lost Everything Between Them** - Descriptions are flattened before they are drawn, and the pattern doing it matched a `<`, anything at all, and the next `>`. So `alert if temp < 5 and pressure > 3 END` drew as **alert if temp 3 END**, and it had been that way since long before v4. Only something markup-shaped is removed now — a `<` followed by a letter, a slash, or a `!` or `?` — and real markup strips exactly as it did (#576, #581)

### Labels & Indicators

- **A Label Pointing at a Home Assistant Image Rendered as Its Own Address** - `label` accepted only `/local/` or a filename ending in one of six extensions, so a person's picture at `/api/image/serve/…` was drawn as those characters in front of the event title, with nothing in the log. On one ordinary instance that hit 52 of 169 entity pictures. An address is now read as an image: anything beginning with `/` or `https://`, plus a relative filename. **A text label beginning with `/` now needs `label_type: text`** (#566)
- **A Today Indicator Pointing at an Image Drew a Plain Dot** - `today_indicator`'s image test named six lower-case extensions and no scheme, so `https://example.com/avatar`, `cover.avif` and even `PHOTO.PNG` all missed it and fell through to `dot` — which is also the default, so the card drew exactly what it would have drawn had the option never been set. Addresses are now read on the same rule `label` uses, and capitalization no longer matters (#569)

### Editor

- **The Editor Could Not Set a Relative Start Date** - `start_date` set to **Relative to Today** drew a date picker for the expression, so the documented grammar — `wednesday`, `start_of_week`, `today+7` — could only be reached by hand-editing YAML. Home Assistant reuses the form control when one selector replaces another in the same position, and a text selector naming no type left the date picker in place. Every text field in the editor now names its type (#589)
- **The Editor Called `show_past_events` "Show Today's Past Events"** - It shows every past event inside the card's configured window, not only today's, so on a card starting a week back the label described a fraction of what the switch did. Corrected in English and in all nine translated editor languages
- **A Calendar's Panel Named It Differently From the Picker Above It** - The Calendars row read _Calendar card pro - family_ while the settings panel a few pixels below read `calendar.calendar_card_pro_family`, which left no reliable way to tell which panel belonged to which row. Panels now carry the same name Home Assistant shows; a calendar removed from Home Assistant keeps its entity id, since that is all that identifies it
- **The Editor Said the First-Listed _Calendar_ Won a Duplicate** - `filter_duplicates` keeps the copy from whichever entry is listed first, and an entry may be a second block of the same calendar — which is exactly what **Duplicate** creates. Naming calendars made that common case read as impossible. Both helpers now name the entry, in English and in all nine translated editor languages

## Related Issues

- [#124](https://github.com/alexpfau/calendar-card-pro/issues/124) - Display age / anniversary by @RK62, supported by @mheidinger, @pyxis1 and @peterdausm
- [#132](https://github.com/alexpfau/calendar-card-pro/issues/132) - Filter based on all-day events by @syst3x
- [#153](https://github.com/alexpfau/calendar-card-pro/issues/153) - Replace text in event titles by @michelnet, supported by @s91nl
- [#163](https://github.com/alexpfau/calendar-card-pro/issues/163) - All-day events that should disappear during the day by @Stefan765
- [#186](https://github.com/alexpfau/calendar-card-pro/issues/186) - Hide or display location based on a regex expression by @mrtag23, with the two-block pattern suggested by @sebatze — answered in full by `filter_field` and `replace_field`
- [#188](https://github.com/alexpfau/calendar-card-pro/issues/188) - Use a calendar entity's own attributes to configure it by @shmuelie — both halves, the color in #314 and the icon here
- [#205](https://github.com/alexpfau/calendar-card-pro/issues/205) - An icon chosen by the meeting location by @loryanstrant — Teams meetings get theirs automatically, and `filter_field: location` with a per-calendar `location_icon` covers the rest, which is the allowlist/blocklist route the issue itself proposed
- [#212](https://github.com/alexpfau/calendar-card-pro/issues/212) - Private calendar, hide details by @oneyozfest182; @Tom-10101 added the repeating-fragment case, which is why replacement is global
- [#215](https://github.com/alexpfau/calendar-card-pro/issues/215) - Use a person entity's picture as a calendar's label by @fl0om, supported by @voyagers21
- [#225](https://github.com/alexpfau/calendar-card-pro/issues/225) - Show only Monday to Friday entries for some calendars by @nytram-md
- [#251](https://github.com/alexpfau/calendar-card-pro/issues/251) - Blocklist based on the duration of events by @tommi1968 — **half-served, do not close.** `event_type: timed` answers the all-day half; the multi-day half needs a span axis the card cannot yet express
- [#282](https://github.com/alexpfau/calendar-card-pro/issues/282) - Render all-day events in the calendar's own color by @Homeassistantfrost, answered by `allday_badge: title`
- [#310](https://github.com/alexpfau/calendar-card-pro/issues/310) - Free/busy support for a shared calendar by @jlorince — answered in both directions, by `label` for an empty title and `replace_with` for a placeholder one. Merging contiguous detail-free events is **declined** and the issue closes in full
- [#314](https://github.com/alexpfau/calendar-card-pro/issues/314) - Use color from entity registry by @Misiu, who also contributed the upstream Home Assistant support
- [#345](https://github.com/alexpfau/calendar-card-pro/issues/345) - Filtering events by description content by @RemyGeode
- [#533](https://github.com/alexpfau/calendar-card-pro/issues/533) - Duplicate a calendar block from the visual editor by @alexpfau
- [#543](https://github.com/alexpfau/calendar-card-pro/issues/543) - Glossary rejected-form matcher missed inflections that change the stem by @alexpfau
- [#557](https://github.com/alexpfau/calendar-card-pro/issues/557) - Card-level Events panel showed the wrong styling controls under a column override by @alexpfau
- [#566](https://github.com/alexpfau/calendar-card-pro/issues/566) - A label pointing at an image outside `/local/` silently rendered as its own URL by @alexpfau
- [#569](https://github.com/alexpfau/calendar-card-pro/issues/569) - `today_indicator` silently fell back to a dot for image addresses its list did not name by @alexpfau
- [#573](https://github.com/alexpfau/calendar-card-pro/issues/573) - `today_indicator` had an undocumented text mode, gated on whether the text contained a digit by @alexpfau
- [#576](https://github.com/alexpfau/calendar-card-pro/issues/576) - A description pairing a `<` with a later `>` lost the prose between them by @alexpfau
- [#581](https://github.com/alexpfau/calendar-card-pro/issues/581) - The description flattening kept 21 shapes a browser discards as a bogus comment by @alexpfau — found by the pre-release audit, so no user ever saw it
- [#582](https://github.com/alexpfau/calendar-card-pro/issues/582) - Nine of fifteen editor dropdowns could lose an option with every gate green, by @alexpfau — a gate rather than a user-visible fix
- [#589](https://github.com/alexpfau/calendar-card-pro/issues/589) - `start_date` set to **Relative to Today** rendered a date picker instead of a text field for the expression, by @alexpfau

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v4.0.0...v4.1.0

---

# Calendar Card Pro v4.0.0

![Calendar Card Pro v4 — the week, side by side](https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/header_column_view.png)

**This is a big one.** 🎉

Two days after this card's first public release, someone opened [#14](https://github.com/alexpfau/calendar-card-pro/issues/14) and asked whether the days could sit side by side instead of stacked on top of each other. That was March 2025. It was asked again in June, again in July, and again in November — the most-requested thing in this project's history, and the one I never had a good answer for. Last year did not leave me the time this card deserved, and some of you waited a lot longer than you should have for it.

So I gave this release the time instead: **560 commits**, and the kind of polish I would want if I were the one installing it. 🗓️ **Column view is here** — the same agenda you already have, rotated, with your events and colors carrying over exactly as they are. And because a layout with its own defaults, its own per-view overrides and its own density rules needs an editor that can actually express them, ⚙️ **the visual editor is rebuilt from the ground up**: nine panels, a search box that reaches any of 119 settings in a keystroke, and a filter that hides everything you have never touched.

Here is the part I am proudest of, though. Both of those are opt-in — most cards will never set `view` or open a form — so this could easily have been a big release for a few people and nothing much for everyone else. It is not. ⚡ Moving the editor into a file that loads only when you open it leaves **a card file 41% smaller to download** on every single dashboard, whether or not you ever touch either feature. 🐛 And behind that sit twenty-three fixes that reach further than any feature does: week numbers wrong for one date in seven outside UTC, a twelve-hour clock handed to 33 of the 64 languages Home Assistant ships, and a `first_day_of_week: system` that quietly answered Monday to every user on earth.

A card that does not set `view` keeps the list it has always had. But a few things change whichever layout you use, so they come first. 👇

## ⚠️ Breaking Changes

- **Manual Installation Now Copies Two Files** - The card is no longer a single file. A release ships `calendar-card-pro.js` and `editor.js`, and the card fetches the editor by URL the first time someone opens it. HACS handles this and needs nothing from you. If you install by copying files into `www/`, download **both** and put them in a folder of their own, such as `www/calendar-card-pro/` — copying only `calendar-card-pro.js` leaves a card that renders normally but reports a missing file when you open the visual editor, and `/config/www/` itself is shared with every other hand-installed card, where a second `editor.js` can take the name. Only `calendar-card-pro.js` is registered as a Lovelace resource; see [Manual Installation](https://calendar-card-pro.alexpfau.com/guide/installation#manual-installation)
- **`event_icon_vertical_alignment` Now Defaults to `top`** - It previously defaulted to `middle`. The option is invisible until a row wraps, and `middle` then centers the icon against the whole wrapped block — a clock or map-marker floating level with neither line of a two-line address. Column view wraps routinely, and the list view wraps on a long location or description, so the default moved to the alignment that reads correctly in both. Set `event_icon_vertical_alignment: middle` to keep the old behavior; see [Spacing & Alignment](https://calendar-card-pro.alexpfau.com/features/layout-appearance#spacing-alignment)
- **`first_day_of_week: system` Now Follows Home Assistant** - `system` is the default, and the editor labels it _Follow Home Assistant_, but it returned Monday for every user on earth. Two faults produced it: the branch never read the **First day of week** setting in the Home Assistant user profile at all, and its language fallback tested for `en-US`, `en-CA` or `es-US` in a string that has always been lowercased before it arrives, so it could not match anything. The setting is now resolved the way Home Assistant resolves it — an explicit weekday in the profile wins, and only when that is left at _Auto_ does the language decide. Upgrading therefore shifts week numbers, week separators and the `start_date: start_of_week` anchor for anyone whose profile or language implies a week that does not begin on Monday — nineteen of the 64 languages Home Assistant ships, seventeen starting on Sunday and Arabic and Persian on Saturday. Set `first_day_of_week: monday` to keep the old behavior; see [Week Numbers & Visual Separators](https://calendar-card-pro.alexpfau.com/features/layout-appearance#week-numbers-visual-separators)
- **Weather Badges Are Styled Through Custom Properties** - The weather icon and text carried their font size and color as inline `style` attributes, which no theme could override. Those attributes are gone, and the six `--calendar-card-weather-*` properties the card was already emitting are now read by the stylesheet instead, making them a real override surface. Two things follow. Card-mod rules that targeted the inline-styled elements need updating — the properties are listed under [Weather Custom Properties](https://calendar-card-pro.alexpfau.com/features/theming#weather-custom-properties). And `weather.date.color` / `weather.event.color` no longer carry a default. They did in 3.x, but it never reached a card that showed weather: `setConfig` merged only the top level, so any `weather:` block replaced the whole default sub-tree. The rendered color came from a fallback in the renderer either way — primary for the day header, secondary for the per-event badge — and both fallbacks now live in the stylesheet with the same values, so the badge looks as it did

## 🎉 New Features

### 🗓️ Column View

**See the week at a glance instead of scrolling through it.** `view: column` lays the days out side by side, one column each, instead of stacking them — the same agenda the list layout already shows, rotated. Your events, labels and colors carry over exactly as they are; only the date moves, from the left of each row to the top of each column. The default is still `list`, so nothing changes until you ask for it (#377, #14, #263, #253)

- **It Falls Back on a Phone** - Columns need width, so a card too narrow to give every day a readable one — `column.min_day_width`, 140 pixels — simply renders as a list instead. The same card can be columns on a desktop dashboard and a list on a phone, with no second card and no conditional wrapper. That is also why the editor annotates list-only options rather than hiding them: hiding a control would remove it for the layout that same card uses on a phone
- **Or Sheds a Day Instead** - If you would rather keep the columns, `column.min_days_to_show` lets a narrowing card drop trailing days one at a time before it gives up on the layout. It defaults to `days_to_show`, which leaves the behavior off, because a card quietly showing four of seven days looks exactly like a card configured for four. `column.min_days_fallback: cramp` keeps every day and lets the columns go narrower still
- **Different Values in Columns Than in the List** - A size tuned for a full-width row is usually wrong in a 140px track, so a nested `column:` block holds the values that apply only when the card renders as columns; anything it does not mention keeps its top-level value. It works in both directions, so an option switched off at the top level can be switched back on for columns. Only presentation options may go there — anything deciding _which_ events are loaded has to hold one value in both layouts, since the card switches between them as the dashboard resizes (see [Overriding Options in Column View](https://calendar-card-pro.alexpfau.com/features/column-view#overriding-options-in-column-view))
- **Two Options Start From a Different Default** - `show_empty_days` and `split_multiday_events` both default to `true` in column view and do **not** inherit the top-level value. A list reads perfectly well with the blank days left out; a row of columns does not, because dropping the empty ones stops the columns corresponding to consecutive days. The same reasoning covers a multi-day event — a column _is_ a day, so an event spanning three of them belongs in all three (see [Options That Start From a Different Default](https://calendar-card-pro.alexpfau.com/features/column-view#options-that-start-from-a-different-default))
- **Separators Rotate into the Gutter** - Day, week and month separators keep their existing options and become full-height vertical rules between the columns, with month taking precedence over week and week over day. A column-only rule can also run under each day header — `column.day_header_separator_width` and `_color` — off by default like every other separator in the card. Switching it on centers it inside the space `column.day_header_gap` already reserves, rather than shifting the layout
- **A Header Per Column** - Week numbers move into each column's header instead of taking a full-width row, and the today indicator becomes a leading marker on the weekday row so it stays unambiguous at any column width — the default `15% 50%` position is calibrated for the list view's narrow date cell and would land inside the day number on a full-width column header
- **Room for the Progress Bar** - A countdown and a progress bar never appear on the same event, so each now gets the treatment it needs instead of one compromise suiting neither. The countdown stays on the time row as trailing text after a middot, breaking at an ordinary word boundary when the column is too narrow; the bar moves to a row of its own under the title, spanning 80% of the column
- **One Click From the Card Picker** - Adding a card **by entity** and picking a `calendar.*` entity now offers two starting points under **Community**: _Calendar Card Pro_ for the list layout and _Calendar Card Pro - Columns_ for this one, each previewed with that calendar's real events. The two differ by a single option, so the second is the fastest way to find out whether you like the layout
- **Your Card-Mod Recipes Work in Both** - Both day containers expose the same four state classes — `today`, `tomorrow`, `future-day` and `weekend` — so one selector list can style either layout. `weekend` is new to the list view's `.day-table`; `.date-column.weekend` is unchanged and still drives `weekend_day_color` and `weekend_weekday_color` (see [Card-Mod Examples](https://calendar-card-pro.alexpfau.com/features/theming#card-mod-examples))

Column view is the days-side-by-side half of #300. A time axis, overlap lanes and a now-line are a genuinely different layout — the two want opposite things from vertical space — and are reserved for a separate view under the name `grid`. They are **not** in this release.

### ⚙️ A Rebuilt Visual Editor

**Configuring the card used to mean scrolling one long form and already knowing what you were looking for.** At 119 options that stopped being reasonable, so the editor is rebuilt from the ground up around finding things: nine panels named for what they configure, a search box that reaches any setting in a keystroke, and a filter that hides everything you have never touched.

It is now built on Home Assistant's own form components rather than a hand-assembled tree of them, and you get two things from that. Every control arrives with the keyboard handling and screen-reader labelling Home Assistant maintains. And the editor stops breaking when Home Assistant renames a component — as it did in 2026.5, when `ha-textfield` was removed and the old editor lost every text field it had.

- **Search** - Type what you are after and the editor collapses to it, dropping the panels — and the groups inside them — that have nothing left, so a match is never hidden behind a heading you forgot to open. It looks at everything on screen: the name of a setting, the sentence explaining it, and the choices a dropdown offers. It also matches the YAML option name, so a key copied out of the configuration reference leads straight to its control
- **Customized Only** - One toggle hides everything still set to the value the card would use anyway, leaving exactly what this card changes — the fastest way to see what a config actually does, or to find the one setting you regret. It reads values the way the card does, so a number written as `"3"` still counts as untouched when `3` is the default (see [Search & Customized Only](https://calendar-card-pro.alexpfau.com/features/editor#search-customized-only))
- **Nine Panels Named for What They Configure** - Calendars, Card & Title, Time Range & Content, Events, Day Header, Layout, Separators, Weather, and Actions & Refresh — named for what you want to change rather than for where the option happens to sit in YAML. Panels open one at a time, and options inside them appear only when they apply
- **Every Calendar's Settings in One Place** - Each configured calendar gets its own collapsible form holding all eleven per-calendar options — the label, three colors, four inheritable switches, the two filters and the compact limit — plus a clipboard for copying settings from one calendar to another. Four of those switches are genuinely three-state, because "follow the card" is not the same as "off"; the editor this replaces drew them unchecked and wrote a literal `false` the first time you touched one, which nothing could take back
- **Per-View Exceptions** - Give an option a different value in column view without leaving the editor or hand-writing a `column:` block. Each exception sits in a collapsed group at the end of the panel that owns the option, beside the value it is an exception to (see [View Exceptions](https://calendar-card-pro.alexpfau.com/features/editor#view-exceptions))
- **Labels You Pick the Way You Think of Them** - A calendar's label can be text, an emoji, an icon or an image, and choosing which gives you the right control for it — Home Assistant's icon picker, say, rather than a box where you have to know `mdi:` already. Most of the time the type is not stored at all: it is read back from the value, so a calendar configured in YAML opens with the right control already selected and no `label_type` option anywhere in it

### 🌍 Eleven Editor Languages

**The editor now speaks your language, completely.** Eleven of them: nine newly translated in full — German, Estonian, Italian, Latvian, Lithuanian, Norwegian Bokmål, Polish, Slovak and Swedish, at 312 of 312 strings each — alongside US English, which lives in code, and British English, which carries only the 36 strings where it differs. The rebuild came with a new and considerably larger string table, so every one of the nine was re-translated against it rather than carried over, and none was lost along the way.

The remaining 24 of the card's 35 languages render the editor in English, which is fully supported. Translation now resolves **per string**, requested language first and English second, so a partial file renders in that language for everything it covers and in English for the rest rather than looking broken. That makes a partial contribution genuinely useful — a language does not have to be finished to be worth having. The calendar itself continues to speak all 35.

### 📏 Per-Field Line Limits

**Stop one long title from pushing the rest of the day off the card.** `title_max_lines`, `time_max_lines` and `location_max_lines` cap how many lines each field may occupy, mirroring the existing `description_max_lines` — a number, `0` for unlimited, and truncated text ends in `...`. They work in both layouts and can be given a different value inside a `column:` block, which is where they earn their keep: a title that runs to four lines in a 140px track pushes every event below it off the screen (see [Limiting Lines Per Field](https://calendar-card-pro.alexpfau.com/features/event-content#limiting-lines-per-field))

### 🌦️ Weather in the Column Layout

**A forecast that fits a 140px column.** In column view an event's weather takes a row beneath the time rather than sitting on the title row beside the summary, where at that width a two-word title breaks into three lines around it. That row shares a leading icon edge with the time, location and description rows, so the condition icon is always shown there.

- **The Condition in Words** - `show_conditions` decides whether the condition is also stated in words alongside the icon — `21° · UV4 · Partly cloudy`. The words come from Home Assistant, which translates all fifteen conditions itself, so they follow the card's configured language and the card ships no condition wording of its own. A middot rather than a comma, because Home Assistant's own vocabulary contains `Clear, night`
- **`weather.event.max_lines`** - Caps how many lines that row may use, `0` for unlimited (see [Weather In The Column Layout](https://calendar-card-pro.alexpfau.com/features/weather#weather-in-the-column-layout))

### 🩺 Diagnosing a Released Build

**Reproduce a bug and actually see why it happened.** A released build prints errors only, so every warning the card raises is invisible to real users — including actionable ones, such as an invalid `start_date` quietly falling back to today. The person best placed to report a problem could not produce the output that would explain it. Running `window.calendarCardProDebug = true` in the browser console turns the detail back on, and `window.calendarCardProLogLevel = 0..3` selects a level directly. Neither persists and neither needs a reinstall: the card reads the flag on its next render, so reproduce the problem without reloading — a reload discards it (see [Reporting a Bug](https://calendar-card-pro.alexpfau.com/contributing#reporting-a-bug))

## ⚡ Performance

None of what follows is opt-in. It applies to every card on every dashboard, including one configured exactly as it was in v3.6.0.

- **The Card File Is 41% Smaller to Download** - The visual editor and its translations are the larger half of the bundle, and most dashboard loads never open it. Splitting the editor into a file the card fetches on demand takes it, and every string it needs, off the path every dashboard pays for. Measured on the production build against v3.6.0, the release before this one: the file every dashboard downloads is **41% smaller** compressed, the figure to compare if your setup serves these files gzipped. On disk — which is what most installs actually transfer — the reduction is larger still, at **45%**. The editor is a separate download paid only by someone who opens it, and only once per version
- **One Card Load Asked Home Assistant for the Same Events Three Times** - Three independent paths start the first load — `setConfig()`, `connectedCallback()`, and the arm of `updated()` that fires when `hass` first arrives — and all three ran before any of them had written the cache. Each therefore found nothing cached and issued its own request: one configured calendar, three round-trips, multiplied by every calendar card on the dashboard and repeated on every page load. A fourth came from the safety net, a retry armed in case Home Assistant attaches the card before handing over its state, which was only ever cancelled while the card was still waiting and so fired even after a successful load. Requests for the same calendars and window are now deduplicated at the API call itself, and the retry is disarmed the moment a load starts with usable state
- **Toggling Two Display Switches No Longer Refetches Your Calendars** - `show_past_events` and `filter_duplicates` are both applied after the data arrives, while building the day list, and neither has any bearing on what the card asks Home Assistant for. Both were nevertheless treated as fetch-affecting, so flipping either switch discarded a still-valid cache entry and spent a network round-trip — and a visible loading state — retrieving a byte-identical payload. The card now re-renders from the data it already has
- **CSS Comments No Longer Ship** - A `css` tagged template's contents are a string literal, so no minifier looks inside one and every explanatory comment in the stylesheet was downloaded by every user. They are now stripped at build time instead of being kept terse in the source

## 🐛 Bug Fixes

### Configuration

- **Sizes Typed Into the Visual Editor Were Thrown Away** - The editor renders twenty-one options — every spacing, font size, icon size and separator width — as free-text fields, and a text field hands its value back as a string, so typing `10` stored `"10"` where CSS needs `10px`. The consequence is worse than an ignored value, because a browser drops the entire declaration rather than the offending token: a typed `event_spacing` took the neighbouring `12px` of padding down with it, and a typed `additional_card_spacing` left the card with no padding at all, looking markedly worse than if the option had never been set. Worse still where the option has no pixel default to fall back on: `title_font_size` is read as `font-size: var(--calendar-card-font-size-title, …)`, and a unitless `24` **substitutes** into that rather than falling back, so the declaration went invalid and the title dropped to its inherited body size — setting the option left the card worse off than never touching it. Bare numbers are now given their unit on every length option, whichever input path they arrive by, including the five whose shipped default is a keyword, a `calc()` or nothing at all and so could not mark them as lengths: `title_font_size`, `progress_bar_width`, `progress_bar_height`, `height` and `max_height`
- **A Separator Set to Zero Still Took Up Its Space** - Whether a separator is drawn at all was decided by matching the literal string `0px`, and `0.0px` or `00px` are perfectly valid ways of writing the same length. A separator written either way rendered an invisible border that still carried a full `day_spacing` margin above and below it, so asking for no separator produced the gap without the line. The numeric part is now parsed rather than matched character by character, so every spelling of zero counts as one
- **Editing a Calendar's Own Settings Appeared To Do Nothing** - Per-calendar options — a label, a color, a per-entity event limit, an allowlist or blocklist — are stamped onto each event while the calendar payload is processed, and every reader prefers that stamp over the live configuration. The card decided whether to reprocess by comparing the entity _identifiers_ alone, which is right for deciding whether to call Home Assistant again and wrong for deciding whether to reprocess, so editing any other per-calendar option left the card unchanged until the next scheduled refresh — up to thirty minutes on the default interval — or a reload. A filter was the sharpest version: an event you had just excluded stayed on screen. Any change to a calendar block now reprocesses the payload already in the cache, with no additional API call
- **An Event Ending Exactly at Midnight Gained a Phantom Extra Day** - The multi-day splitter decided whether an event crossed into the next day by comparing its end against the last millisecond of the day it started on. Midnight is one millisecond past that, so an event running 23:00 to 00:00 — a perfectly ordinary way to say "until the end of the evening" — was classified as multi-day and produced a second entry whose start and end were the same instant. The event appeared twice: once where it belonged, and once as a zero-length entry at the top of the following day. The next day is now entered only when the event genuinely extends past the first instant of it, so an event that really does run past midnight keeps its true end time
- **Two Cards With Different Week Starts Shared One Cache Entry** - `first_day_of_week` moves the fetch window whenever `start_date` is week-relative, but the event cache key left it out. Two cards over the same calendars and window — one set to `sunday`, the other to `monday` — therefore collided on a single entry, and whichever was fetched first was served to both, so one of them showed the wrong week. The resolved weekday is now part of the key, and its parameter is typed as a number so the raw setting cannot be passed again by mistake. Only week-relative start dates are affected: an absolute `start_date` resolves to the same window whatever the week begins on
- **A Slow Reply From the Previous Calendar Could Replace the New One** - Fetching events is asynchronous, and the card read its own identity when a reply arrived rather than when the request was issued. Every edit starts a fresh request, so two are routinely in flight at once, and their latencies are unrelated — the older one can settle last. When it did, it committed the previous calendar's events _and_ stamped them with the current identity, so the check that exists to notice events no longer matching the query reported that they matched, and the wrong calendar stayed on screen until the next scheduled refresh. Each request now takes a monotonic ticket, and a reply whose ticket has been superseded discards itself
- **One Malformed Event Could Empty the Whole Card** - Home Assistant's calendar API is supposed to supply a start and an end, but the payload is produced by whichever integration backs the entity — CalDAV, ICS, Google or a third-party one — so an incomplete event does arrive in practice. Duplicate filtering read both without checking they were there, and it did not cost that event its row: it threw, and the card rendered nothing at all, taking every other event and every other calendar down with it. Only cards with `filter_duplicates` enabled could reach it, which is why it went unreported. Events missing a start or an end are now dropped with a warning naming how many, and everything beside them renders
- **A Start Date That Never Existed Silently Became a Different Day** - A fixed `start_date` is checked part by part — a month of 1 to 12, a day of 1 to 31 — and the assembled date is then tested for validity. That test can never fail: JavaScript does not reject February 30, it rolls it forward into March, so the check passed, the warning promising a fallback to today never printed, and the card quietly showed a window starting three days after the one that was asked for. Every impossible day that clears a 31-day bound behaves this way, and the further out of range the date, the further the window slides. The parts are now read back off the assembled date, so an impossible date falls back to today and says so
- **A Corrupted Cache Entry Was Rendered Instead of Refetched** - A cached entry was read back from browser storage and trusted on the strength of being valid JSON. Anything that parsed was treated as events, and a text value was the dangerous shape: iterating a string yields its characters, so the card built a row per character and still counted the read as a hit, which suppressed the refetch that would have replaced it. Nothing the card writes today produces such an entry, but an older version, another tab, or any of the storage-syncing add-ons people run can. A parsed entry is now checked for the shape the card assumes, and one that fails is evicted so the ordinary miss path refetches it
- **A Bare `hold_action:` Killed the Tap As Well** - Writing `hold_action:` with nothing after it is valid YAML that parses to null, and the card read that as "there is a hold action" when it armed the hold timer but as "there is none" when the press ended. A long press drew the hold indicator and then did nothing — and because the press had already been marked as a hold, the tap action did not run either, so the card stopped responding to an ordinary tap for as long as the key was there. Both ends now agree on what an empty action means

### Appearance

- **A Themed `accent_color` Never Reached the Card** - An `accent_color` written as a CSS variable — `var(--primary-color)`, or anything a theme defines — was composited for `event_background_opacity` by emitting `rgba(var(--calendar-color-rgb, 3, 169, 244), …)`, against a variable this project defines nowhere and no theme knows about. The fallback therefore won every time, and the fallback is `#03a9f4`, the default `accent_color` — so a themed card never looked broken, it looked like it had ignored your theme. Both the background tint and the progress bar now use `color-mix()`, which carries the configured color through without having to resolve it
- **Entity Labels Broke the Alignment of Wrapped Titles** - A glyph or emoji label before an event title left continuation lines starting under the label rather than under the title text; the label now hangs so wrapped titles align
- **Wrapped Event Titles Ignored `event_font_size`** - The block holding an event title declared no line height of its own, so a title that wrapped was spaced on Home Assistant's leading — a fixed 22.4px — instead of the card's. Lowering `event_font_size` then made it look worse rather than better, because the pitch stayed where it was while the glyphs shrank away from it, opening a gap wider than the lines it separated. Column view showed it most, since narrow columns wrap titles routinely. Wrapped titles now use the card's own leading and tighten as the font does; a single-line title keeps the spacing it had in 3.x
- **Sizes Written in `em`, `rem` or `calc()` Were Silently Read as Pixels** - `day_spacing` and `day_font_size` are CSS lengths, and the card honored them as written in most places while quietly converting them to pixels in the few sizes derived from them. `day_spacing: 2em` spaced the day blocks by `2em` but the rules between them by `2px`, so the separators collapsed into the content they divide; `day_font_size: 2em` gave a day number a `3.5px` column to sit in, and a `calc()` value produced no size at all. Derived lengths now scale in the unit they were written in, and anything the card cannot resolve is handed to the browser, which can. Pixel values — the defaults, and what nearly every configuration uses — render exactly as before

### Dates & Times

- **Week Numbers Were Wrong for One Date in Seven Outside UTC** - Both numbering methods built their two dates from local components and then measured the gap between them in milliseconds, so a daylight-saving transition falling inside that gap left the elapsed time an hour short of — or an hour past — a whole number of days, and the rounding that followed tipped the result by a full week. The two methods round in opposite directions, which makes the defect a mirror image: `iso` was wrong only in the southern hemisphere and `simple` only in the northern, each on roughly one date in seven. Sydney showed ISO week 15 on a date in week 14; Berlin and New York showed week 14 on a date in week 15. The arithmetic is now done in UTC internally, where a day is 24 hours by definition, and is verified against every date from 2015 to 2035 across seven zones
- **The Last Day of the Calendar Could Lose Its "No Events" Placeholder** - The same defect in a second place. The empty-day filler measured how wide its window was by subtracting two locally built midnights, so a transition inside that window left the elapsed time short of a whole number of days and the floor that followed dropped it to one day fewer. The loop then stopped a day early, and a day with nothing scheduled vanished from the card instead of showing its placeholder. It needed three things at once — `show_empty_days` enabled, a window spanning the March or October transition, and no events on the last day of it — which is why it went unreported for so long
- **A 24-Hour Locale Could Still Get a 12-Hour Clock** - `time_24h` defaults to `system` and Home Assistant's own time format setting defaults to `language`, so for anyone who has changed neither the clock was chosen from the language alone — by a hardcoded list of twenty-four "likely 24-hour" languages that disagreed with the platform's locale data for 33 of the 64 languages Home Assistant ships. The region was discarded before the lookup, so `en-GB` took the American answer; the list named the macrolanguage `no`, which never matches the `nb` and `nn` tags Home Assistant sends; and Greek and Korean were wrong outright. Ukrainian, Hebrew, Thai, Vietnamese, Icelandic, Catalan, Estonian, Latvian and a dozen more read `1:00 PM` where their language writes `13:00`. A second fault decided the `system` branch by searching the formatted string for `AM` or `PM`, which recognises only an unpunctuated Latin day period, so Greek `1 μ.μ.` and Arabic `1 م` were read as 24-hour. Both are now a single query to the platform's own locale data, which agrees with it for all 64

### Weather

- **"Nowhere" Was the Most Expensive Weather Setting** - The weather position offers "Nowhere" alongside the date column, the event row and both. Picking it drew no weather anywhere, as intended — but it fell through the branch that decides which forecasts to subscribe to and landed on the arm reserved for the positions that draw the most, so the option that renders nothing quietly subscribed to both the daily and hourly forecast streams. It now subscribes to neither
- **A Weather Block Without a Position Drew Nothing** - `weather.position` defaults to `date`, and the documentation says so, but that default only ever reached half the card. A `weather:` block naming an entity and leaving `position` out replaced the shipped block wholesale, so the value arrived unset: the half deciding which forecasts to subscribe to applied the default and dutifully fetched the daily forecast, while both halves that draw the badge compared the raw value, matched nothing, and rendered nothing at all. The card paid for a forecast stream and showed no weather. Only hand-written YAML could reach it, since the editor writes the block out in full. All three now resolve the default in one place
- **The Editor Showed Five Weather Toggles Off While the Card Drew Them On** - Every nested weather option is read as "on unless explicitly false", so a `weather:` block that names an entity and leaves the rest out renders conditions and temperatures anyway. The editor bound that block exactly as written, and a checkbox given nothing to bind draws unchecked — so five toggles sat off in the editor while the card was visibly drawing them. The one panel whose job is to show you what the card is doing was the one contradicting it, and only for hand-written YAML, since a configuration saved from the editor writes the block whole. The weather block is now filled in from its defaults before the form binds to it — `setConfig` merges nested blocks key by key rather than replacing them wholesale — and stripped back down again on write, so the form states the truth without expanding anyone's YAML
- **The Editor Wrote a Weather Color Into Your Configuration** - `weather.event.color` shipped a default, and the editor writes the whole weather block back the moment you pick an entity — so that default was copied into the user's YAML, where it became indistinguishable from a deliberate choice forever after. A card nobody had styled ended up with a weather badge pinned to the primary text color, beside siblings that were not. The default is now absent so it is never created, and each placement supplies the color it actually wants. A configuration already saved in this state keeps its explicit value; delete the `color` line to pick up the per-placement fallback
- **Changing the Weather Entity Left the Old Entity's Forecast on Screen** - Switching to a different weather entity tore down the old subscription but never cleared the forecast it had already delivered, so the card kept drawing the previous entity's conditions and temperatures under the new configuration until the replacement subscription happened to emit. Where the new entity does not offer that forecast type at all there was no later emission to correct it, and the old data simply stayed. The forecasts are now cleared when the entity changes, and only when it changes

### Translations

- **Weekday Names Were Capitalized Mid-Sentence** - Full weekday names are rendered in exactly one place, in the running text after "until", and 17 of 35 languages stored a capital there — Swedish read `till Måndag, 5 Jan` where it wants `till måndag`. Fixed in ten languages: nine lower-cased against `dayjs`, and Polish given the genitive its preposition governs. Seven more need an inflected form that no in-repo evidence supplies, so they are deliberately left flagged rather than half-fixed
- **Romanian Diacritics** - Restored throughout the Romanian translation

## Related Issues

- [#14](https://github.com/alexpfau/calendar-card-pro/issues/14) - Add Column View to Calendar-Card-Pro by @chrannen
- [#190](https://github.com/alexpfau/calendar-card-pro/issues/190) - Location length selector by @joaopequeno-git — answered by `location_max_lines`, a line cap rather than the character cap requested
- [#253](https://github.com/alexpfau/calendar-card-pro/issues/253) - Landscape mode - days next to each other on desktop and tablet by @fugazzy
- [#263](https://github.com/alexpfau/calendar-card-pro/issues/263) - Horizontal mode by @wsw70
- [#290](https://github.com/alexpfau/calendar-card-pro/issues/290) - Navigation path autocomplete by @oerix — the rebuilt editor uses Home Assistant's action selector, which supplies the dashboard-path picker
- [#300](https://github.com/alexpfau/calendar-card-pro/issues/300) - Time grid + seven days view (columns) by @rozrabiak — the columns half only; the time grid is a separate view and is not in this release
- [#377](https://github.com/alexpfau/calendar-card-pro/issues/377) - [Epic] Column view — days side by side by @alexpfau

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v3.6.0...v4.0.0

---

# Calendar Card Pro v3.6.0

**A documentation site of its own, and six fixes for defects that made the card look broken rather than merely wrong.** Everything that used to be buried in a very long README now lives at [calendar-card-pro.alexpfau.com](https://calendar-card-pro.alexpfau.com), with a page per feature and a complete configuration reference. Alongside it: a card that no longer disappears behind a red error box because of one stray line of YAML, per-calendar settings that take effect when you change them instead of whenever a cache happens to expire, and text that stops vanishing mid-word.

## 🎉 New Features

### 📚 A Documentation Site

- **[calendar-card-pro.alexpfau.com](https://calendar-card-pro.alexpfau.com)** - The full manual is now a searchable site rather than a README you scroll through: a page per feature, a [complete configuration reference](https://calendar-card-pro.alexpfau.com/reference/configuration) listing every option with its type and default, a [usage guide](https://calendar-card-pro.alexpfau.com/guide/usage) that starts from a working card, and [ready-made examples](https://calendar-card-pro.alexpfau.com/reference/examples). The README is now a landing page that points at it, so installation and a first working card are the first things you see

## 🐛 Bug Fixes

### Reliability

- **One Stray Line of YAML Took Down the Whole Card** - A bare `-` in the `entities:` list, left behind while editing or written as `entities: [~]`, parses to null. The config normalizer accepted it and then read a property off it, throwing before the card rendered — so Home Assistant replaced the entire calendar with a red error box. Malformed entries are now discarded, which is what the surrounding code always intended (#389)
- **Per-Calendar Settings Ignored Until the Cache Expired** - Events were cached after processing, but the cache key described only what had been _fetched_ — the calendars and the time window. Every other option the processing step reads was invisible to it, so editing a per-calendar label, colour or toggle appeared to do nothing until the entry aged out. The cache now stores the raw calendar payload and reprocesses it on every read, so edits apply immediately; per-calendar event limits were also silently degrading on a cache hit and no longer do

### Appearance

- **Titles Ellipsised When Nothing Had Been Truncated** - Event titles showed a trailing `…` at certain card widths even though no characters had been dropped, and at slightly narrower widths the ellipsis ate one or two real characters before the title finally wrapped. The card offers no title-truncation option, so that ellipsis could only ever announce a truncation that had not happened
- **Words Disappeared Mid-Character in Descriptions and Locations** - The description, location and time rows could shrink below the width of their own longest word and clip it mid-glyph, with no ellipsis to indicate anything was missing — measured on a 300px card, a 179px word in a 167px box painted 12 pixels of its last character and dropped the rest. Long words now wrap instead of being cut off

### Countdown

- **Multi-Day Countdowns Disagreed From Row to Row** - With `split_multiday_events` enabled a multi-day event renders one row per day, and each row was counted differently: the first measured wall-clock time and lost a day after midday, the middle rows counted calendar days, and the last counted to a midnight that exists only because of the split. A holiday four days out read `in 3 days / in 5 days / in 6 days / in 6 days`. Every row now counts whole calendar days to its own date, so the sequence reads consecutively; this also fixes countdowns vanishing from just the middle rows when `show_countdown_allday` was off (Thanks @Scooshie and @BalooDK, #344)

### Configuration

- **Options Removed in v3.0.0 Were Ignored in Silence** - Five options dropped in the v3.0.0 cleanup — `max_events_to_show`, `vertical_line_color`, `horizontal_line_width`, `horizontal_line_color` and `row_spacing` — were discarded without comment for anyone configuring the card in YAML: the value vanished, its replacement took the default, and nothing anywhere said so, which reads as "the update changed my styling". Each removed option is now reported in the browser console together with the option that replaces it. The visual editor already offered a one-click upgrade; this closes the gap for everyone who never opens it

## 🔧 Under the Hood

Groundwork for the [column view](https://github.com/alexpfau/calendar-card-pro/issues/377): the renderer's leaf elements and the event presentation model moved into modules of their own, and whether an all-day event shows a time row is now decided by the formatter instead of by substring-matching the string it had just produced — a test that had no margin in the eight languages whose "until" translation is two characters long. The list view's rendered DOM is byte-identical throughout, now pinned by a test suite so that stays true.

## Related Issues

- [#344](https://github.com/alexpfau/calendar-card-pro/issues/344) - Countdown display appears one day short for all-day calendar events by @Scooshie

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v3.5.0...v3.6.0

---

# Calendar Card Pro v3.5.0

**Cards that hide themselves when there is nothing to show, start dates that follow the week, titles rendered from Home Assistant templates — and a fix that restores the card title to its intended size.** This release is mostly about fitting the card to the dashboard around it: disappearing when it is empty, saying something useful when a day has no events, anchoring to next Monday instead of a date you keep updating, and driving the title from Home Assistant itself. The card is also easier to find in the first place, now that Home Assistant offers it directly when you add a calendar entity.

## 🎉 New Features

### 🫥 Empty State Control

- **`hide_when_empty` Option** - Removes the entire card from the dashboard when there are no upcoming events, so the cards around it close the gap instead of leaving a "No upcoming events" placeholder behind. A conditional card cannot do this, because this card is not backed by an entity of its own. Defaults to `false`, so existing cards are unchanged (#286)
- **`empty_day_text` Option** - Replaces the text shown on a day that has no events, so a meal-plan calendar can read "Leftovers" instead of "No upcoming events". The `✓` prefix is dropped for custom text and kept for the default, and clearing the field restores both (#279, #197)

The card deliberately never hides while you are editing the dashboard, never hides an error state, and never hides because a compact limit collapsed it — emptiness is measured against the fully expanded event set.

### 📅 Flexible Start Dates

`start_date` now accepts an anchor plus offsets, so a card can follow the calendar rather than a date you have to keep editing:

- **Week Anchor** - `start_of_week` resolves to Monday or Sunday according to the card's `first_day_of_week` setting
- **Weekday Anchors** - `saturday`, or the short form `sat`, resolves to the next Saturday, counting today if today is already Saturday
- **Composable Offsets** - `+N` / `-N` days, `+Nw` / `-Nw` weeks and `+<weekday>` / `-<weekday>` jumps combine on any anchor: `start_of_week+7`, `today+sat+7`, `monday+1w`

Parsing is case-insensitive and ignores whitespace, and existing values such as a fixed `2025-07-01`, `today+7` and `+3` behave exactly as before. The documentation has worked examples of every anchor and offset combination — see [Start Date Configuration](https://calendar-card-pro.alexpfau.com/features/start-date-offset#start-date-configuration) (#296, #276, #193)

### 🏷️ Templated Titles

- **Home Assistant Templates in `title`** - A title containing `{{ ... }}` or `{% ... %}` is rendered by Home Assistant and updates live, so a card can show `{{ now().strftime('%-d %B %Y') }}` or pull a value straight from a sensor. There is no new option to switch on — a title without template syntax is passed through untouched. Template errors are reported under the Title field in the visual editor, and a template that starts failing keeps the last good title on screen rather than blanking the card (#303)

### 🔎 Easier to Find

- **Suggested in the Card Picker** - Home Assistant 2026.6 and newer show Calendar Card Pro under **Community** when you add a card by entity and pick a `calendar.*` entity, pre-filled with that calendar and previewed with its real events. Until now the card only appeared in the full card list, so finding it meant already knowing it existed. There is nothing to configure, and older Home Assistant versions are unaffected (#373)

## 🐛 Bug Fixes

### Appearance

- **Card Title Rendered as Body Text** - The card header was styled entirely through Polymer `--paper-font-headline_-_*` variables that Home Assistant no longer defines. With no fallback values every declaration became invalid, so the title inherited body text and a titled card had no visual hierarchy at all — the card title looked identical to an event title beneath it. Titles now render at their intended size, weight and opacity. **Titled cards become roughly 10px taller and their titles noticeably larger**, which is how they were always meant to look; set `title_font_size` explicitly if you preferred the smaller text (#369)

### Reliability

- **A Calendar That Failed to Load Looked Like an Empty Calendar** - A calendar the card could not read returned zero events, which was indistinguishable from a calendar with nothing in it. The card stated there were no upcoming events, and with `hide_when_empty` enabled it removed itself from the dashboard entirely — an unreachable integration could quietly erase a card, leaving nothing on screen to explain why. Failed fetches are now tracked separately, so the card stays visible and shows its error state instead of asserting that the calendar is empty
- **A Failed Refresh Blanked Events Already on Screen** - Each fetch replaced the event list wholesale, so a single failed poll emptied a populated card until the next successful one. Events already on screen now survive a failed refresh, scoped to the current configuration so that pointing a card at a mistyped entity still clears the previous calendar's events rather than showing them indefinitely
- **Empty Results Cached During an Outage** - An empty result was cached even when an entity had failed, so a transient outage could persist emptiness and keep serving it after the calendar had recovered. Empty results are no longer cached when any entity failed

### Configuration

- **Card With No Entities Stuck on "Loading calendar events..."** - A card with an empty `entities` list never finished its initial load, so it showed the loading message indefinitely and its error state was unreachable. It now reports the misconfiguration instead

### Visual Editor

- **Blank Date Picker for Relative Start Dates** - The editor treated anything that was not a bare number as a fixed date, so documented values such as `today+7` — and the ISO dates Home Assistant itself writes — opened an empty date picker that was one click away from overwriting the configured value. Relative expressions now route to the relative field and keep their value, and ISO dates hand their date portion to the picker (#365)

## Related Issues

- [#193](https://github.com/alexpfau/calendar-card-pro/issues/193) - Weekday Support for Calendar Cards by @goegsig
- [#197](https://github.com/alexpfau/calendar-card-pro/issues/197) - Empty day custom text by @schnipzel35
- [#276](https://github.com/alexpfau/calendar-card-pro/issues/276) - Relative Offset with Weekdays by @jkadw
- [#279](https://github.com/alexpfau/calendar-card-pro/issues/279) - Custom text on empty event days by @DJKatastrof
- [#286](https://github.com/alexpfau/calendar-card-pro/issues/286) - Hide when "No Upcoming Events" by @catdogmaus
- [#296](https://github.com/alexpfau/calendar-card-pro/issues/296) - Add "start_of_week" keyword for start_date to allow for clean weekly offsets by @matthiasnielsen1
- [#303](https://github.com/alexpfau/calendar-card-pro/issues/303) - Support template in title by @EvertJob
- [#365](https://github.com/alexpfau/calendar-card-pro/issues/365) - Visual editor blanks the date picker for relative and ISO `start_date` values by @alexpfau
- [#369](https://github.com/alexpfau/calendar-card-pro/issues/369) - Card title renders as body text by @alexpfau
- [#373](https://github.com/alexpfau/calendar-card-pro/issues/373) - Suggest Calendar Card Pro in the card picker for calendar entities by @alexpfau

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v3.4.0...v3.5.0

---

# Calendar Card Pro v3.4.0

**Weather across the full day range, correct all-day countdowns, and a card that no longer empties itself when a number field is cleared.** This release closes a set of gaps where the card silently rendered less than it should, and adds editor guidance so the configurations that quietly do nothing become visible while you are creating them.

## 🎉 New Features

### ⏳ Countdown Control

- **`show_countdown_allday` Option** - Hide the countdown on all-day events while keeping it on timed ones. Defaults to `true`, so existing cards are unchanged (#323)

### 🧭 Compact Mode Guidance

Two configurations look perfectly reasonable but produce a card that is identical before and after an `expand` action. Both now surface a warning in the visual editor:

- **Missing Compact Limits** - Shown when an `expand` action is configured but no compact limit is set anywhere, including per-entity `compact_events_to_show` overrides
- **Inert `compact_days_to_show`** - Shown when `compact_days_to_show` is not lower than `days_to_show`, in which case it is silently clamped and has no effect
- **Helper Text for `compact_events_to_show`** - A note explaining that the limit only takes effect once the selected day range actually contains more events than the limit

The warnings are advisory only — nothing is blocked and no runtime behavior changes.

## 🐛 Bug Fixes

### Countdown

- **All-Day Countdowns Off By One** - All-day countdowns were measured from the current instant rather than the calendar day, so they showed the wrong number for roughly half of every day, flipping at midday. An all-day event on the following day also counted down in hours, which is meaningless for an event with no time of day. All-day countdowns now measure whole calendar days from the start of today; timed events are unchanged (#344)

### Weather

- **Missing Weather on Timed Events** - Home Assistant's hourly forecast only spans about two days, and with `weather.position: event` any timed event beyond that horizon silently showed nothing, even though the daily forecast for that same date was already loaded. Timed events now fall back to their day's forecast, so weather appears across the full range instead of only the first day or two. The new `weather.event.daily_forecast_fallback` option (default `true`) turns the fallback off for anyone who would rather see nothing than a daily high next to a 09:00 event (#336)

### Configuration

- **Cleared Number Fields Could Blank the Card** - Clearing a numeric field in the visual editor saved an empty string instead of removing the option. Empty strings slipped past the card's existing guards and then coerced to zero, which dropped every event from a single calendar or, in the case of `days_to_show` and the global `compact_events_to_show`, rendered the entire card empty. Empty and invalid numbers are now ignored throughout, and configurations already saved in this state repair themselves on load (#327)

### Compact Mode

- **Expand Blocked by Valid Limits** - `tap_action: expand` did nothing when the only compact limit in play was `compact_events_to_show: 0` or a per-entity override. The first case left a card that rendered empty with no way to get back, because zero was treated as "no limit set". Both configurations now expand and collapse correctly (#335)

### Translations

- **Raw Key Names in the Visual Editor** - The description toggle and its helper text rendered as the literal strings `show_description` and `entity_show_description_note` in Estonian, Lithuanian, Norwegian Bokmål, Polish, Slovak and Swedish. All eleven editor languages are now complete against the English reference

### Console

- **Source Map 404 on Every Page Load** - Every build appended a `sourceMappingURL` comment referencing a `.map` file that is never published through HACS, so anyone with browser devtools open saw a 404 on each load. Sourcemaps are no longer emitted, and CI now fails if the reference ever returns (#358)

## ⚡ Performance

- **Memoized Color Conversion** - Resolving a color to RGBA created a temporary element, appended it to the document and read back its computed style — a forced synchronous layout that ran once per rendered event, on every render. Results are now cached, removing hundreds of forced layouts per refresh on large calendars. Theme-dependent `var(...)` colors are unaffected and still repaint correctly on a theme change

## 🔧 Technical Changes

- Documented two previously unstated aspects of `filter_duplicates` in the README: the first-listed calendar wins a duplicate and takes its styling with it, and matching ignores the source calendar entirely, so identically named concurrent events merge even within a single calendar
- Added a CI guard that fails the build if a `sourceMappingURL` comment or a `dist/*.map` file ever reappears

## Related Issues

- [#304](https://github.com/alexpfau/calendar-card-pro/issues/304) - 2 different calendars have an event at the same time and only 1 event shows in the calendar by @nytram-md
- [#323](https://github.com/alexpfau/calendar-card-pro/issues/323) - Add option to disable countdown to all-day events by @doctorkb
- [#327](https://github.com/alexpfau/calendar-card-pro/issues/327) - Standard view doesn't show all day events in initial view by @FS1961
- [#335](https://github.com/alexpfau/calendar-card-pro/issues/335) - 'action: expand' does not work by @fredokl
- [#336](https://github.com/alexpfau/calendar-card-pro/issues/336) - Weather icons missing on days containing timed events by @harryvandervossen
- [#344](https://github.com/alexpfau/calendar-card-pro/issues/344) - Countdown display appears one day short for all-day calendar events by @Scooshie
- [#358](https://github.com/alexpfau/calendar-card-pro/issues/358) - Source map error by @tomlut

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v3.3.0...v3.4.0

---

# Calendar Card Pro v3.3.0

**Home Assistant 2026.5+ visual editor compatibility, two new languages, and important color and relative-time fixes.** This release restores the visual editor on recent Home Assistant versions, brings the card to 35 languages, and resolves several long-standing color and translation issues.

## 🎉 New Features

### 🌐 New Language Additions

Two new languages bring the total to **35**:

- **British English** (`en-GB`) - Complete interface and editor translation (Thanks @martinconroy, #334)
- **Latvian** (`lv`) - Complete interface and editor translation (Thanks @djadjuks, #340)

### 🌐 Expanded Editor Language Support

Three new editor translations bring the visual editor to **11 languages** total (English, British English, German, Norwegian Bokmål, Swedish, Slovak, Polish, Estonian, Lithuanian, Italian, Latvian):

- **Italian Editor Translation** - Complete translation for the visual configuration editor, along with refinements to existing Italian interface strings (Thanks @papperone, #333)
- **British English Editor Translation** - Complete translation for the visual configuration editor
- **Latvian Editor Translation** - Complete translation for the visual configuration editor

## 🐛 Bug Fixes

### Compatibility

- **Home Assistant 2026.5+ Visual Editor** - Restored the text input fields in the visual editor, which disappeared entirely on Home Assistant 2026.5 and later after the `ha-textfield` component was removed. The editor now detects `ha-input` where available and falls back to `ha-textfield` on older versions, so a single build keeps working across both (#338)

### Event Colors

- **`event_color` Now Applied Correctly** - Fixed `event_color` being ignored whenever no per-entity color was configured, which caused affected events to always fall back to the default accent color (Thanks @astraios-de, #341)

### Translations

- **Catalan and Romanian Relative Times** - Fixed relative time strings such as "in 2 days" silently falling back to English for Catalan and Romanian, both of which were missing their Day.js locale registration
- **Latvian Locale Registration** - Completed the Latvian registration so its relative times resolve correctly rather than falling back to English

## 🔧 Technical Changes

- Added `AGENTS.md` documenting repository conventions, the branch model, and the translation checklist for AI coding agents
- Corrected contributor guidance in `CONTRIBUTING.md`, which previously directed pull requests at the wrong base branch
- Added TypeScript type checking (`tsc --noEmit`) to the CI pipeline
- The release workflow now publishes the curated notes from `docs/RELEASE_NOTES.md` instead of auto-generating a commit list

## Related Issues

- [#284](https://github.com/alexpfau/calendar-card-pro/issues/284) - event_color doesn't work by @ZakOyten
- [#338](https://github.com/alexpfau/calendar-card-pro/issues/338) - Missing ha-textfield options in visual editor by @EMERALD0874

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v3.2.0...v3.3.0

---

# Calendar Card Pro v3.2.0

**Event descriptions, weather UV index, RTL support, and Home Assistant 2026.3 compatibility.** This release introduces major new display features alongside critical compatibility updates and significant bug fixes.

## 🎉 New Features

### 📝 Event Description Display

Calendar Card Pro now supports displaying event descriptions directly below event titles, giving users more context at a glance without opening the event details:

- **`show_description` Option** - Toggle display of event descriptions globally or per entity (Thanks @IT-BAER, #277)
- **`description_max_lines` Option** - Limit displayed lines with CSS line-clamp and `...` truncation (0 = unlimited)
- **Automatic HTML Processing** - HTML tags are stripped and HTML entities are decoded for clean, readable text
- **Full Styling Control** - Configurable `description_font_size`, `description_color`, and `description_icon_size`

### 🌤️ UV Index Display

Weather forecasts now support UV index information, displayable in both date column and event positions:

- **`show_uv_index` Option** - Show UV index in weather forecasts for both date and event positions (Thanks @jandechent, #273)
- **`uv_index_threshold` Option** - Only display the UV index when it exceeds a configurable threshold value (e.g., set to 3 to hide low UV readings)

### 🎨 Enhanced Customization

- **Event Icon Vertical Alignment** - New `event_icon_vertical_alignment` option (`top`, `middle`, `bottom`) to control vertical positioning of time, location, and description icons relative to their text
- **Label Icon Color** - New per-entity `label_icon_color` option to customize the color of `mdi:` and other icon-type labels independently from event text color, with full visual editor support (Thanks @aw1604, #302)
- **Two-Digit Hours** - New `time_two_digit_hours` option to pad single-digit hours with a leading zero (e.g., `09:00` instead of `9:00`)

### 🔄 Improved Loading UX

- Events now remain visible during background data refresh instead of being replaced by a loading spinner
- A subtle, non-intrusive spinner appears in the top-right corner during refresh
- Added `aria-busy` attribute on the card for improved accessibility
- Distinguished initial load (full spinner) from background refresh (subtle indicator)

### ↔️ RTL Language Support

- Added right-to-left (RTL) support for event borders and accent lines using CSS logical properties, enabling proper display for RTL languages such as Hebrew and Arabic (Thanks @baruchiro, #275)

### 🌐 New Language Additions

Three new languages bring the total to **33**:

- **Estonian** (`et`) - Complete interface and editor translation
- **Lithuanian** (`lt`) - Complete interface and editor translation
- **Turkish** (`tr`) - Complete interface translation (Thanks @ofilis, #268)

### 🌐 Expanded Editor Language Support

Three new editor translations bring the visual editor to **8 languages** total (English, German, Norwegian Bokmål, Swedish, Slovak, Polish, Estonian, Lithuanian):

- **Polish Editor Translation** - Complete translation for the visual configuration editor interface
- **Estonian Editor Translation** - Complete translation for the visual configuration editor interface
- **Lithuanian Editor Translation** - Complete translation for the visual configuration editor interface

## 🐛 Bug Fixes

### Compatibility

- **Home Assistant 2026.3+ Compatibility** - Migrated `ha-select` dropdowns to the new WebAwesome API introduced in HA 2026.3, preventing visual editor rendering failures
- **Browser_mod Compatibility** - Delegated tap/hold actions to Home Assistant's native action handler, restoring compatibility with browser_mod and similar custom integrations

### Weather & Performance

- **Weather WebSocket Subscription Leak** - Fixed a memory leak caused by weather forecast WebSocket subscriptions accumulating over time without proper cleanup (#291)
- **Enhanced Refreshing and Caching Logic** - Improved data refresh reliability with better cache invalidation and smarter refresh triggers (#297)

### Location & Description Processing

- **Location Display Corruption Fix** - Removed redundant location/description processing in the renderer that could corrupt location strings when using a custom `remove_location_country` regex pattern—e.g., a regex like `New York|USA` could inadvertently blank the location after double-processing (Thanks @sevorl, #331)

### Visual Editor

- **Date Picker Fix** - Replaced the broken date picker component with a native date input for reliable start date selection
- **Start Date Offset Field** - Fixed the start_date relative offset field (`today+N`) vanishing during editing
- **Label Icon Color Editor** - Added `label_icon_color` to the visual editor entity configuration panels

### Display & Rendering

- **Non-MDI Icon Prefix Support** - Fixed rendering of non-`mdi:` icon prefixes (e.g., `fas:`, `hass:`) in labels and today indicators
- **Loading Spinner Positioning** - Adjusted the loading spinner position to respect the card's border radius

### Translation Fixes

- **Norwegian** - Corrected day and month name capitalization and preposition usage
- **Slovak** - Fixed a typo in the Slovak translation
- **Estonian** - Corrected the Estonian language mapping in localize.ts

### Build & Infrastructure

- **Production Build Fixes** - Resolved production build issues by removing development mode warnings and optimizing build configurations
- **Dependency Updates** - Updated project dependencies

## Related Issues

- [#259](https://github.com/alexpfau/calendar-card-pro/issues/259) - RTL Language event alignment by @dmatik
- [#261](https://github.com/alexpfau/calendar-card-pro/issues/261) - Relative date goes back to fixed date when entering +1 by @iAmRenzo
- [#267](https://github.com/alexpfau/calendar-card-pro/issues/267) - Multiple lit warnings in browser console by @Hitman247m
- [#268](https://github.com/alexpfau/calendar-card-pro/pull/268) - Turkish Translation by @ofilis
- [#273](https://github.com/alexpfau/calendar-card-pro/pull/273) - UV index display by @jandechent
- [#275](https://github.com/alexpfau/calendar-card-pro/pull/275) - RTL support for event borders and accent lines by @baruchiro
- [#277](https://github.com/alexpfau/calendar-card-pro/pull/277) - Event description display by @IT-BAER
- [#280](https://github.com/alexpfau/calendar-card-pro/issues/280) - fire-dom-event not correctly implemented by @johnmph
- [#291](https://github.com/alexpfau/calendar-card-pro/issues/291) - Weather integration does not unsubscribe from websocket forecast events by @PaulVanSchayck
- [#297](https://github.com/alexpfau/calendar-card-pro/issues/297) - Calendar not updated by @L0bit0
- [#302](https://github.com/alexpfau/calendar-card-pro/pull/302) - Label icon color support by @aw1604
- [#307](https://github.com/alexpfau/calendar-card-pro/issues/307) - Icon labels prefix causes custom icons to be blank by @Xalvas
- [#312](https://github.com/alexpfau/calendar-card-pro/pull/312) - Estonian translation by @taims11
- [#326](https://github.com/alexpfau/calendar-card-pro/issues/326) - Reload UI Error and Constant erroring by @buckswheats14
- [#328](https://github.com/alexpfau/calendar-card-pro/issues/328) - Start date dropdown doesn't work by @Hepatic
- [#331](https://github.com/alexpfau/calendar-card-pro/pull/331) - Remove redundant double formatLocation call by @sevorl

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v3.1.0...v3.2.0

---

# Calendar Card Pro v3.1.0

**Enhanced internationalization and improved customization.** This release significantly expands language support for the visual configuration editor while adding powerful new customization options and fixing important display issues.

## 🎉 New Features

### 🌐 Expanded Editor Language Support

Calendar Card Pro's visual configuration editor now supports three additional languages, making configuration accessible to even more users:

- **Norwegian Bokmål Editor Translation** - Complete translation for the visual configuration editor interface (Thanks @mathiasbk, #235)
- **German Editor Translation** - Complete translation for the visual configuration editor interface (Thanks @NetSecond, #237)
- **Swedish Editor Translation** - Complete translation for the visual configuration editor interface (Thanks @JonasHedberg, #238)

The visual editor now supports 5 languages total: English, Slovak, Norwegian, German, and Swedish.

### 🆕 New Language Addition

- **Bulgarian Language Support** - Added complete Bulgarian translation for the calendar card interface, bringing the total number of supported languages to **30**! (Thanks @kyutov, #246)

### 🎨 Enhanced Styling Capabilities

- **Tomorrow CSS Class** - Added new HTML `tomorrow` CSS class to tomorrow's events, enabling users to use card-mod to apply specific styling to tomorrow's events that's distinct from other future events. See the ReadMe for an example. (Thanks @Squazel, #249)

## 🐛 Bug Fixes

### Weather Display Improvements

- **Zero Temperature Display Fix** - Fixed an issue where minimum temperature values of exactly 0° would not be displayed in the date column when `show_low_temp: true` was configured. The condition now properly handles zero values by checking for `undefined` instead of using truthy evaluation. (Thanks @DaveOzzie, #252)

### Layout and Container Issues

- **Grid Container Overflow Fix** - Resolved an issue where the calendar card would exceed its container boundaries and overlay other sections when `grid_options.rows` was configured. The card now properly respects container boundaries in all grid configurations. (Thanks @Deltids, #233)

## Related Issues

- [#235](https://github.com/alexpfau/calendar-card-pro/pull/235) - Added editor values to Norwegian bokmål language by @mathiasbk
- [#237](https://github.com/alexpfau/calendar-card-pro/pull/237) - Update de.json (complete) by @NetSecond
- [#238](https://github.com/alexpfau/calendar-card-pro/pull/238) - Swedish Translation by @JonasHedberg
- [#246](https://github.com/alexpfau/calendar-card-pro/pull/246) - Add support for Bulgarian language by @kyutov
- [#248](https://github.com/alexpfau/calendar-card-pro/issues/248) - [Feature]: Include HTML class to indicate "tomorrow" by @Squazel
- [#249](https://github.com/alexpfau/calendar-card-pro/pull/249) - feat(tomorrow): Added new HTML class 'tomorrow' by @Squazel
- [#252](https://github.com/alexpfau/calendar-card-pro/issues/252) - [Bug]: Weather minimum temperature not displayed if it's zero degrees by @DaveOzzie
- [#233](https://github.com/alexpfau/calendar-card-pro/issues/233) - [Bug]: Calendar card exceeds container when grid_options.rows is set by @Deltids

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v3.0.6...v3.1.0

---

# Calendar Card Pro v3.0.6

## 🎉 New Features

- **Slovak Editor Translation** - Added complete Slovak translation for the visual configuration editor, making Slovak the second fully supported editor language after English. (Thanks @jose1711, #230)

## 🐛 Bug Fixes

- **Event Background Color Fix** - Fixed an issue where the event background color did not correctly use the global `accent_color` setting when no entity-specific `accent_color` was defined. The event background now properly matches the global accent color setting.
- **Slovak Translation Typo Fix** - Fixed a small typo in the Slovak translation for the calendar card interface. (Thanks @jose1711, #230)

## Related Issues

- [#230](https://github.com/alexpfau/calendar-card-pro/pull/230) - Update Slovak translation by @jose1711
- [#232](https://github.com/alexpfau/calendar-card-pro/pull/232) - Update FUNDING.yml by @benjamin-dcs

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v3.0.5...v3.0.6

---

# Calendar Card Pro v3.0.5

## 🐛 Bug Fixes

- **Allowlist/Blocklist Filtering Fix** - Fixed incorrect behavior when using multiple configurations for the same calendar entity with different allowlist/blocklist filters. Each entity configuration is now processed independently, correctly applying filters and event limits.
- **Empty Space Removal** - Resolved an issue causing excessive empty space when `compact_events_to_show` was set only at the entity level without a global limit. Days without visible events are now properly filtered out, eliminating unnecessary empty space.
- **Ukrainian Translation Fix** - Corrected incorrect Ukrainian translations for calendar elements.

## Related Issues

- [#228](https://github.com/alexpfau/calendar-card-pro/issues/228) - Calendar event filtering applies incorrectly to multiple instances of the same calendar entity by @Zerosignal84
- [#223](https://github.com/alexpfau/calendar-card-pro/issues/223) - Incorrect Ukrainian translation by @merlin-zaraza
- [#224](https://github.com/alexpfau/calendar-card-pro/pull/224) - Fix Ukrainian translation by @merlin-zaraza

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v3.0.4...v3.0.5

---

# Calendar Card Pro v3.0.4

## 🐛 Bug Fixes

- **Fixed accent color backgrounds** - Resolved an issue where event background colors wouldn't display properly when using named colors like "blue" in the accent_color setting (RGB and hex values were unaffected)

## Related Issues

- [#219](https://github.com/alexpfau/calendar-card-pro/issues/219) - Shaded Accent Backgrounds fail after 3.0.x by @dml105

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v3.0.3...v3.0.4

---

# Calendar Card Pro v3.0.3

**Editor functionality and documentation fixes.** This release addresses issues with the visual editor and clarifies documentation for filtering options.

## 🐛 Bug Fixes

- **Fixed entity picker selection in editor** - Resolved an issue where in rare cases calendar and weather entity selections wouldn't register in the dropdown, preventing users from selecting or changing weather entities through the UI
- **Clarified blocklist/allowlist documentation** - Updated field descriptions to correctly specify pipe separator (|) rather than commas, matching the actual implementation

## Related Issues

- [#214](https://github.com/alexpfau/calendar-card-pro/issues/214) - Entity picker selection doesn't register in editor by @mhoogenbosch and @dives11
- [#216](https://github.com/alexpfau/calendar-card-pro/issues/216) - Incorrect blocklist/allowlist format documentation by @Kuddelsoft

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v3.0.2...v3.0.3

---

# Calendar Card Pro v3.0.2

**Configuration and editor bugfixes.** This release addresses issues with configuration handling discovered after the v3.0.0 release.

## 🐛 Bug Fixes

- **Fixed configuration filtering for weather settings** - Resolved UI synchronization issues by preserving the complete weather configuration structure even when values match defaults, preventing toggle switches and selectors from becoming out of sync
- **Fixed all-day event weather display** - Ensured daily weather forecasts are properly fetched and displayed for all-day events when weather position is set to "event"

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v3.0.1...v3.0.2

---

# Calendar Card Pro v3.0.1

**Configuration and editor bugfixes.** This release addresses issues with configuration handling discovered after the v3.0.0 release.

## 🐛 Bug Fixes

- **Fixed configuration bloat** by properly handling default values and empty strings
- **Fixed week numbers unexpectedly showing** when they shouldn't be enabled
- **Fixed UI-only fields** being incorrectly saved to user configurations
- **Improved code documentation** for special cases in the editor

## Related Issues

- [#209](https://github.com/alexpfau/calendar-card-pro/issues/209) - Week separator requires week number by @LiquidPT

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v3.0.0...v3.0.1

---

# Calendar Card Pro v3.0.0

**Visual configuration meets weather integration.** This major release transforms how you interact with and view calendar information, combining intuitive visual configuration with powerful weather forecasts—making your calendar both easier to set up and more contextually informative than ever before.

## 🎉 New Features

### ⚙️ Visual Configuration Editor

Calendar Card Pro now includes a comprehensive visual editor that makes configuration simple and intuitive! This highly-requested feature provides a rich, guided interface for customizing every aspect of your calendar card.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_editor.png" alt="Visual Configuration Editor" width="600"><br>

- **Native Home Assistant Design** - Built with the same UI components as Home Assistant for perfect visual integration and consistent theming
- **Smart, Context-Aware Interface** - Options only appear when relevant, reducing clutter and simplifying configuration
- **Organized Configuration Sections** - Settings are grouped into logical, collapsible panels for easy navigation
- **Automatic Config Upgrader** - ✨ Detects deprecated settings and updates your configuration with one click
- **Specialized Input Helpers** - Advanced pickers for entities, icons, colors and other complex options
- **Mobile-Friendly Design** - Fully responsive interface that works on any device

> **Upgrading from previous versions?** When you first open the editor after updating, any deprecated parameters in your configuration will be automatically detected. Simply click the "Update config..." button that appears to instantly migrate to the latest parameter names!

> **Note:** The visual configuration editor is currently only available in English. The configured calendar card will still display in your selected language, but the editor interface itself is English-only at this time.

<details>
<summary>Editor Feature Details</summary>

- **Logical Organization** - Edit configuration in intuitive sections including Calendar Entities, Core Settings, Appearance & Layout, Date Display, Event Display, Weather Integration, and Interactions
- **Dynamic Fields** - Options for styling and advanced features only appear when their parent features are enabled
- **Smart Validation** - Type-specific input fields with validation ensure your configuration is always correct
- **Visual Helpers** - Specialized selectors for today indicators, calendar labels, and other visual elements
- **Enhanced Accessibility** - Inclusive design principles ensure the editor is usable by everyone

</details>

### 🌦️ Weather Integration

Calendar Card Pro now supports displaying weather forecasts directly alongside your calendar events! This powerful new integration allows you to see the expected weather conditions for each day or for specific events.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_weather.png" alt="Weather Integration" width="600"><br>

- **Dual Display Positions**: Show weather in the date column, event column, or both
- **Customizable Information**: Choose what weather data to display independently for each position
- **Per-Position Styling**: Control the appearance and content of weather data independently in each position
- **Automatic Forecast Matching**: Weather data automatically matches the correct day or event time
- **Home Assistant Integration**: Uses your existing weather entities and requires no additional setup

> **Pro Tip:** The new visual editor makes configuring weather integration simple! Just select your weather entity and customize display options through the intuitive Weather Integration panel.

<details>
<summary>Manual YAML Configuration Details</summary>

```yaml
type: custom:calendar-card-pro
# Basic weather configuration
weather:
  entity: weather.your_weather_entity
  position: date # Options: 'date', 'event', or 'both'
  date:
    show_conditions: true
    show_high_temp: true
    show_low_temp: false
  event:
    show_conditions: true
    show_temp: true
```

For full parameter documentation including styling options, see the [Weather Integration docs](https://calendar-card-pro.alexpfau.com/features/weather).

</details>

### 🕒 Improved Time Format Detection

Calendar Card Pro now correctly integrates with all Home Assistant time format settings:

- **Complete HA Integration** - Properly detects and respects all four Home Assistant time format options: 12-hour, 24-hour, language-based, and system-based settings
- **Smart Language Detection** - When HA is set to use language-based time format, the card intelligently determines the appropriate format based on the language
- **System Settings Support** - Properly detects system/browser time format preferences when HA is configured to use them
- **Override Capability** - Still allows explicit time format configuration via the card's `time_24h` setting, independent of Home Assistant settings

### New Languages

Extended language support to further regions, so that 29 languages are now supported:

- **Croatian Language** - Added complete Croatian translations for all calendar elements

### Parameter Updates

The following parameters have been renamed or removed in v3.0.0 (the editor will automatically detect and update these for you):

- `max_events_to_show` → `compact_events_to_show` (both global and entity-level)
- `vertical_line_color` → `accent_color`
- `horizontal_line_width` → `day_separator_width`
- `horizontal_line_color` → `day_separator_color`

## 🐛 Bug Fixes

### Today Indicator Emoji Detection

- **Improved Emoji Support** – Today indicator now reliably detects and displays all emoji characters, including complex and multi-codepoint emojis, by using Unicode property escapes for robust emoji detection.

### Entity-level Settings Consistency

- **Fixed Entity-level Location Display** - Entity-specific `show_location: true` now correctly overrides the global `show_location: false` setting, ensuring consistent behavior with other entity-level settings like `show_time`.

## Related Issues

This release addresses community-reported issues:

- [#107](https://github.com/alexpfau/calendar-card-pro/issues/107) - Weather Forecast Integration by @rothomas
- [#196](https://github.com/alexpfau/calendar-card-pro/issues/196) - Auto-detect 12/24h time format from HA by @tomofdarkness
- [#199](https://github.com/alexpfau/calendar-card-pro/pull/199) - Added Croatian language translation by @adamivangrgic

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v2.4.5...v3.0.0

---

# Calendar Card Pro v2.4.5

**Consistent calendar display in all scenarios.** This release fixes an important bug affecting the display of empty days when an API call returns no events.

## 🐛 Bug Fixes

### Completely Consistent Empty Days Display

- **Unified Empty Days Logic** - Removed separate rendering paths for different empty day scenarios, ensuring consistent behavior in all cases
- **Fixed Show Empty Days Setting** - Corrected the handling of `show_empty_days: true` when the calendar API returns zero events
- **Proper Days To Show Respect** - The card now correctly honors the `days_to_show` setting even when there are no calendar events
- **Single Code Path** - Simplified the code by using a single, unified approach to empty days generation in all scenarios

## 📖 Documentation Improvements

### New Card-Mod Examples

- **Time Next to Event Title** - Added documentation for displaying time in the same row as event titles using card-mod, keeping location on its own row below:

```yaml
card_mod:
  style: |
    div.event-content {
      display: grid;
      grid-template-areas: 
        "title time"
        "location location";
      grid-template-columns: 1fr auto;
      column-gap: 10px;
      row-gap: 0px;
    }

    div.summary {
      grid-area: title;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    div.time {
      grid-area: time;
      white-space: nowrap;
    }

    div.location {
      grid-area: location;
      white-space: normal;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    div.time-location {
      display: contents;
    }
```

## Related Issues

This release addresses community-reported issues:

- [#37](https://github.com/alexpfau/calendar-card-pro/issues/37) - Added documentation for showing time in the same row as event titles using card-mod

## How Has This Been Tested

Testing has been conducted across:

- Empty calendar scenarios where API returns zero events
- Multiple `days_to_show` values (2, 3, 5, 7)
- Both `show_empty_days: true` and `show_empty_days: false` settings
- Different combinations of compact and expanded modes
- Various calendar entity configurations
- Card-mod customization examples

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v2.4.4...v2.4.5

---

# Calendar Card Pro v2.4.4

**More consistent empty days behavior.** This release fixes an important bug affecting the display of empty days, ensuring the calendar shows exactly what you expect in all configurations.

## 🐛 Bug Fixes

### Improved Empty Days Display

- **Fixed Empty Days Behavior** - Resolved an issue where empty days weren't consistently displayed when `show_empty_days: true` was configured, particularly at the end of the date range
- **Proper Mode Handling** - Fixed how empty days interact with compact mode settings, correctly handling both `compact_days_to_show` and `compact_events_to_show` parameters
- **Edge Case Support** - Better handling of date ranges with sparse events, ensuring consistent behavior regardless of event distribution
- **Parameter Validation** - Ensures `compact_days_to_show` never exceeds `days_to_show` to prevent showing empty days beyond the API fetch range

## Related Issues

This release addresses a community-reported issue:

- [#189](https://github.com/alexpfau/calendar-card-pro/issues/189) - Fixed bug where empty days weren't shown at the end of the date range when `show_empty_days: true` was configured

## How Has This Been Tested

Testing has been conducted across:

- Multiple calendar configurations with various `days_to_show` ranges
- Scenarios with events in different distribution patterns (beginning, middle, or end of range)
- Different combinations of compact mode parameters
- Various empty days settings
- Configurations where `compact_days_to_show` is greater than `days_to_show`

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v2.4.3...v2.4.4

---

# Calendar Card Pro v2.4.3

**Bug fixes for edge cases.** This release addresses several critical edge case bugs around the display of week separators and empty days, ensuring the calendar always behaves predictably in all configurations.

## 🐛 Bug Fixes

### Fixed Week Separator Display

- **Week/Month Separator Precedence** - Corrected a bug where week separators weren't displaying when month boundaries coincided with week boundaries and the `month_separator_width` was set to '0px'
- **Proper Visual Hierarchy** - Week separators now appear correctly when they should take precedence over invisible month separators

### Improved Empty Days Handling

- **Fixed Days_to_Show Behavior** - Resolved an issue where the calendar would incorrectly skip empty days and show events from future days instead of properly displaying "No events" messages
- **Consistent Empty State Display** - Empty state message now consistently shows when there are no events within the configured time range

## Related Issues

This release addresses community-reported issues:

- [#160](https://github.com/alexpfau/calendar-card-pro/issues/160) - Fixed bug where the calendar would show future days' events instead of properly respecting the `days_to_show` parameter
- [#175](https://github.com/alexpfau/calendar-card-pro/issues/175) - Fixed week separators not showing when they coincide with month boundaries

## How Has This Been Tested

Testing has been conducted across:

- Multiple calendar configurations with various `days_to_show` and `start_date` settings
- Scenarios with only past events today but events tomorrow
- Calendars with month/week boundaries falling on the same day
- Various combinations of separator width settings

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v2.4.2...v2.4.3

---

# Calendar Card Pro v2.4.2

**More accessible and more reliable.** This release brings important bug fixes and language enhancements to provide a more robust and internationally accessible calendar experience.

→→→ Please see the [🆕 What's New](https://calendar-card-pro.alexpfau.com/guide/whats-new) page in the documentation for an overview of v2.4 features with links to their detailed documentation. ←←←

## 🎉 New Features

### New Languages

Extended language support to further regions, so that 28 languages are now supported:

- **Catalan Language** - Added complete Catalan translations for all calendar elements
- **Romanian Language** - Added complete Romanian translations for all calendar elements

## 🐛 Bug Fixes

### Translation Enhancements

Fixed issue with translations in date column not respecting HA system language.

### Event Display Corrections

Fixed visual bugs that affected event display:

- **Today's All-Day Event Display** - Corrected a bug where today's all-day events were incorrectly shown grayed out as if they were past events
- **Week Separator Consistency** - Ensured week separators are consistently displayed for all weeks, even when events are missing on Sunday and Monday

### Documentation Updates

- **Configuration Variables Table** - Fixed table formatting in ReadMe Configuration Variables section
- **Consistent Parameter Naming** - Updated documentation with consistent parameter naming throughout
- **Enhanced Card_mod Examples** - Improved card_mod examples for transparent backgrounds
- **Contribution Instructions** - Updated contribution guidelines to include additional files

## Related Issues

This release addresses several community-reported issues:

- [#169](https://github.com/alexpfau/calendar-card-pro/issues/169) - Fixed translation issues in date column (reported by @medapayne)
- [#174](https://github.com/alexpfau/calendar-card-pro/issues/174) - Fixed today's all-day events incorrectly appearing grayed out (reported by @jonicunha)
- [#175](https://github.com/alexpfau/calendar-card-pro/issues/175) - Fixed inconsistent display of week separators (reported by @LiquidPT)
- [#180](https://github.com/alexpfau/calendar-card-pro/issues/180) - Improved card_mod examples for transparent backgrounds (reported by @Victorsoeby)
- [#168](https://github.com/alexpfau/calendar-card-pro/pull/168) - Fixed Configuration Variables table formatting (contributed by @forsethc)
- [#178](https://github.com/alexpfau/calendar-card-pro/issues/178) - Added Romanian language support (contributed by @chr02ha)
- [#181](https://github.com/alexpfau/calendar-card-pro/issues/181) - Added Catalan language support (contributed by @rserentill)

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v2.4.1...v2.4.2

Thank you to everyone who contributed feature requests and bug reports that made this release possible!

---

# Calendar Card Pro v2.4.1

**Edge case handling and visual refinement.** This update addresses two specific user-reported issues to ensure your calendar card displays correctly in all scenarios.

→→→ All bug fixes are fully compatible with existing configurations, requiring no changes to your cards. ←←←

## 🐛 Bug Fixes

### Fixed Empty Day Display Issue

Resolved a bug where days with no events were being skipped if:

- A specific `start_date` was configured
- That date had no events
- The following day contained at least one event

Now the calendar correctly shows "No upcoming events" for the configured start date, rather than skipping ahead to the next day with events.

### Improved Scrollbar Behavior

Enhanced the scrollbar handling to:

- Show vertical scrollbars only when hovering and content exceeds the container height
- Never show horizontal scrollbars regardless of content width
- Maintain consistent behavior across all major browsers (Chrome, Firefox, Safari, Edge)

## Related Issues

This release addresses the following user-reported issues:

- [#160](https://github.com/alexpfau/calendar-card-pro/issues/160) - Fixed bug where empty day was skipped when start_date is static and the following day has events
- [#162](https://github.com/alexpfau/calendar-card-pro/issues/162) - Fixed horizontal scrollbar appearing when hovering over calendar

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v2.4.0...v2.4.1

Thank you to everyone who contributed bug reports that made this release possible!

---

# Calendar Card Pro v2.4.0

**Visually intelligent and precisely configured.** This release brings visual highlights for the current day, progress tracking for running events, and enhanced compact mode controls - making Calendar Card Pro more visually informative and customizable than ever.

→→→ Please see the [🆕 What's New](https://calendar-card-pro.alexpfau.com/guide/whats-new) page in the documentation for an overview of v2.4 features with links to their detailed documentation. ←←←

## 🎉 New Features

### Today Indicator

Visually highlight the current day in your calendar with customizable indicators:

```yaml
# Enable and choose indicator type
today_indicator: true # Simple dot indicator
today_indicator: pulse # Animated pulsing dot
today_indicator: glow # Glowing dot effect
today_indicator: mdi:star # Custom Material Design icon
today_indicator: 🎯 # Emoji character
today_indicator: /local/custom-indicator.png # Custom image

# Position the indicator precisely
today_indicator_position: '15% 50%' # Left-center (default)
today_indicator_position: '85% 15%' # Top-right corner
```

- **Multiple Indicator Types** - Choose from dots, animations, icons, emojis, or custom images
- **Precise Positioning** - Control exact placement with CSS-like position syntax
- **Perfect Centering** - Transform-based alignment ensures proper centering
- **Theme Integration** - Indicator color follows your Home Assistant theme

### Today's Date Styling

Customize the appearance of today's date with dedicated color options:

```yaml
# Style today's date components individually
today_weekday_color: '#03a9f4' # Color for today's weekday name
today_day_color: '#03a9f4' # Color for today's day number
today_month_color: '#03a9f4' # Color for today's month name
```

- **Component-Level Control** - Independently style the weekday name, day number, and month
- **Smart Inheritance** - Undefined values automatically inherit from base or weekend styling
- **Priority System** - Today's styling takes precedence when today falls on a weekend
- **Enhanced Visual Cues** - Makes the current day immediately identifiable at a glance

### Progress Bars for Running Events

Show visual progress indicators for events that are currently in progress:

```yaml
# Enable progress bars for running events
show_progress_bar: true
progress_bar_color: '#03a9f4'
progress_bar_height: '10px'
progress_bar_width: '60px'
```

- **Real-time Updates** - Progress bars show the current completion percentage of events
- **Customizable Appearance** - Control color, height, and width to match your theme
- **Automatic Calculation** - Intelligently determines how much of the event has completed
- **Visual Timeline** - Quickly see how far along your current activities are

### Split Multi-Day Events

Display multi-day events on each day they cover for better visibility:

```yaml
# Show multi-day events on every day they cover
split_multiday_events: true

# Control splitting on a per-calendar basis
entities:
  - entity: calendar.personal
    split_multiday_events: true
  - entity: calendar.work
    split_multiday_events: false
```

- **Improved Conflict Detection** - Easily see when multi-day events overlap with other activities
- **Complete Daily View** - See all active events for any given day at a glance
- **Consistent Formatting** - Maintains proper time and styling information for each segment
- **Calendar-Specific Control** - Enable or disable splitting per calendar entity

### Enhanced Compact Mode Controls

Gain precise control over your compact calendar view:

```yaml
# Display fewer days in compact mode
compact_days_to_show: 2 # Show just 2 days in compact mode
days_to_show: 7 # Show full 7 days when expanded

# Limit events in compact mode
compact_events_to_show: 5 # Show only 5 events in compact mode

# Ensure complete days are shown
compact_events_complete_days: true # Never show partial days
```

- **Optimized Space Usage** - Show fewer days in compact mode while keeping more days available when expanded
- **Clearer Parameter Naming** - More intuitive configuration with `compact_events_to_show`
- **Complete Days Option** - Prevent confusion by showing all events from partially visible days
- **Backward Compatible** - Legacy `max_events_to_show` parameter still supported

## Related Issues

This release addresses the following feature requests and bug reports:

- [#100](https://github.com/alexpfau/calendar-card-pro/issues/100) - Show progress bar for running events (requested by @vichjiri)
- [#93](https://github.com/alexpfau/calendar-card-pro/issues/93) - Limit to number of days instead of events (requested by @mr-light-show)
- [#81](https://github.com/alexpfau/calendar-card-pro/issues/81) - Soft events limit (requested by @noxhirsch)
- [#140](https://github.com/alexpfau/calendar-card-pro/issues/140) - Show "Today" for events on the current day (requested by @martinsheldon)

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v2.3.1...v2.4.0

Thank you to everyone who contributed feature requests and bug reports that made this release possible!

---

# Calendar Card Pro v2.3.1

**Polish and refinement.** This minor update addresses a visual inconsistency with scrollbars and improves Slovak language support, ensuring your calendar cards look cleaner and function more smoothly.

→→→ All bug fixes and improvements are fully compatible with existing configurations, requiring no changes to your cards. ←←←

## 🐛 Bug Fixes

### Fixed Scrollbar Visibility Issue

Fixed an issue where scrollbars were always visible rather than appearing only when hovering.

### Improved Slovak Translation

Enhanced Slovak language support with more accurate translations.

## Related Issues

This release addresses the following issues:

- [#146](https://github.com/alexpfau/calendar-card-pro/issues/146) - Fixed scrollbar always showing instead of only on hover in both Chrome and Firefox (by @martinsheldon)
- [#147](https://github.com/alexpfau/calendar-card-pro/pull/147) - Improved Slovak translation (contributed by @jose1711)

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v2.3.0...v2.3.1

Thank you to everyone who contributed bug reports and translation improvements that made this release possible!

---

# Calendar Card Pro v2.3.0

**Time-aware and visually enhanced.** This release brings dynamic countdown displays, weekend styling, and flexible date ranges that adapt to your needs, making Calendar Card Pro more informative and visually distinct than ever before.

→→→ Please see the [🆕 What's New](https://calendar-card-pro.alexpfau.com/guide/whats-new) page in the documentation for an overview of v2.3 features with links to their detailed documentation. ←←←

## 🎉 New Features

### Countdown Display

Show how much time remains until an event starts with the new `show_countdown` option:

```yaml
# Enable countdown display for upcoming events
show_countdown: true
```

- **Automatic Time Units** - Shows days remaining for future events, hours for same-day events
- **Multi-Language Support** - Countdown text automatically uses your configured language
- **Subtle Design** - Unobtrusive display that complements the existing time information
- **Enhanced Awareness** - Quickly see which events are coming up soon

### Weekend Day Styling

Make weekend days visually distinct with dedicated color options:

```yaml
# Style weekend days differently
weekend_weekday_color: '#E67C73' # Color for Sat/Sun weekday names
weekend_day_color: '#E67C73' # Color for weekend day numbers
weekend_month_color: '#E67C73' # Color for month names on weekends
```

- **Enhanced Visual Organization** - Weekend days stand out from weekdays
- **Complete Control** - Separately style weekday names, day numbers, and month names
- **Theme Integration** - Works with Home Assistant theme variables and custom colors
- **Improved Readability** - Easier to distinguish between work days and weekend days

### Dynamic Start Date with Relative Offsets

Define "floating" start dates relative to the current day:

```yaml
# Start date examples:
start_date: 'today+7' # Always show events starting 7 days from today
start_date: '+3' # Shorthand for today+3
start_date: 'today-2' # Show events starting from 2 days ago
start_date: '-1' # Shorthand for today-1 (yesterday)
```

- **Automatic Adjustment** - Date range automatically updates as days pass
- **Shorthand Notation** - Simplified syntax with + and - operators
- **Fixed or Dynamic** - Use absolute dates for fixed ranges or relative offsets for floating windows
- **Flexible Planning** - Perfect for showing "next two weeks" or "current week plus 3 days" views

### Automatic Hyphenation

Long words (especially compound words in languages like German) now wrap more elegantly with automatic hyphenation.

### Enhanced Cache Management

Improved caching mechanism by adding version-aware caching to automatically invalidate incompatible cache data after updates.

## 🐛 Bug Fixes

- **Fixed All-Day Event Sorting** - All-day events are now properly sorted by calendar entity order first, then alphabetically
- **Improved Multi-Day Event Handling** - Multi-day events that begin before a custom start date now display consistently
- **Cache Invalidation After Updates** - Prevents blank cards after HACS updates by adding version numbers to cache keys

## Related Issues

This release addresses the following feature requests and bug reports:

- [#67](https://github.com/alexpfau/calendar-card-pro/issues/67) - Days remaining countdown (requested by @jelmerwouters-topicus)
- [#76](https://github.com/alexpfau/calendar-card-pro/issues/76) - Time until the event countdown (requested by @pol409887)
- [#98](https://github.com/alexpfau/calendar-card-pro/issues/98) - Show weekends in different color (requested by @yornola)
- [#103](https://github.com/alexpfau/calendar-card-pro/issues/103) - End date customization (requested by @tkabt06)
- [#105](https://github.com/alexpfau/calendar-card-pro/issues/105) - Start days ahead option (requested by @pol409887)
- [#133](https://github.com/alexpfau/calendar-card-pro/issues/133) - Add hyphens:auto (requested by @sevorl)

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v2.2.1...v2.3.0

Thank you to everyone who contributed feature requests and bug reports that made this release possible!

---

# Calendar Card Pro v2.2.1

**Stability and polish.** This release focuses on fixing issues with advanced filtering techniques introduced in v2.2.0, enhancing event organization, and adding more language support while maintaining full compatibility with existing configurations.

→→→ All bug fixes and improvements are fully compatible with existing configurations, requiring no changes to your cards. ←←←

## 🎉 New Features

### Enhanced All-Day Event Organization

All-day events occurring on the same day are now automatically sorted alphabetically:

```yaml
# Events like these will now be sorted alphabetically:
# "1. Breakfast"
# "2. Lunch"
# "3. Dinner"
```

- **Improved Readability** - Events with similar importance now appear in predictable order
- **Perfect for Task Lists** - Ideal for meal plans, to-do lists, and other numbered items
- **Automatic Organization** - No configuration needed - just works

### Improved Time String Formatting

All event time strings now automatically have their first letter capitalized:

- **Consistent Typography** - Every time string begins with a capital letter
- **Enhanced Readability** - More professional appearance across all calendar events
- **Language-Aware** - Works correctly with all supported languages

### New Language Support

Added support for two new languages:

- **Thai** - Added complete Thai language support
- **Slovak** - Added complete Slovak language support

This brings the total to 26 supported languages in Calendar Card Pro!

## 🐛 Bug Fixes

### Fixed Advanced Filtering Issues

Fixed a critical issue with the advanced filtering features introduced in v2.2.0:

```yaml
entities:
  - entity: calendar.family
    allowlist: 'shopping|grocery'
    label: '🛒'
    accent_color: '#1e88e5'
  - entity: calendar.family
    allowlist: 'birthday|anniversary'
    label: '🎉'
    accent_color: '#e91e63'
```

- **Proper Style Application** - Fixed styles and labels not being correctly applied when filtering the same calendar entity multiple times
- **Configuration Persistence** - The card now properly maintains entity configuration throughout the event processing pipeline
- **Styling Consistency** - Each filtered event now correctly receives its intended styling, labels and accent colors

### Improved Past Events Visibility

Fixed dimming effects for past events when show_past_events is enabled:

```yaml
show_past_events: true
```

- **Visual Distinction** - Past events now properly display with 60% opacity for better visual hierarchy
- **Consistent Styling** - Applied to all parts of the event (title, time, and location)
- **Restored Functionality** - Brings back the visual dimming that was present in previous versions

## Related Issues

This release addresses the following issues:

- [#125](https://github.com/alexpfau/calendar-card-pro/issues/125) - Fixed filtering and styling for multiple entity configurations of the same calendar (reported by @dg9bew)
- [#129](https://github.com/alexpfau/calendar-card-pro/issues/129) - Fixed past events not being dimmed when show_past_events is enabled (reported by @andyblac)
- [#119](https://github.com/alexpfau/calendar-card-pro/issues/119) - Added alphabetical sorting for all-day events that occur on the same day (requested by @joos81)
- [#121](https://github.com/alexpfau/calendar-card-pro/issues/121) - Capitalized first letter of event time strings (suggested by @PrinterElf)
- [#122](https://github.com/alexpfau/calendar-card-pro/issues/122), [#123](https://github.com/alexpfau/calendar-card-pro/issues/123) - Added Thai language support (contributed by @Aekung)
- [#127](https://github.com/alexpfau/calendar-card-pro/issues/127), [#128](https://github.com/alexpfau/calendar-card-pro/issues/128) - Added Slovak language support (contributed by @delneto)

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v2.2.0...v2.2.1

Thank you to everyone who contributed bug reports, feature requests, translations, and suggestions that made this release possible!

---

# Calendar Card Pro v2.2.0

**Calendar filtering and customization, redefined.** This release focuses on giving you precise control over which events appear on your dashboard and how they're displayed, with powerful filtering capabilities and enhanced visual options.

→→→ Please see the [🆕 What's New](https://calendar-card-pro.alexpfau.com/guide/whats-new) page in the documentation for an overview of v2.2 features with links to their detailed documentation. ←←←

## 🎉 New Features

### Advanced Event Filtering

Calendar Card Pro now provides powerful filtering capabilities with regex-based `blocklist` and `allowlist` patterns for each calendar entity:

```yaml
# Exclude specific events by pattern:
entities:
  - entity: calendar.work
    blocklist: 'Private|Conference' # Hide private meetings and conferences

# Only show specific events:
entities:
  - entity: calendar.family
    allowlist: 'Birthday|Anniversary' # Only show birthdays and anniversaries
```

- **Per-Entity Filtering** - Each calendar can have its own filter rules
- **Regular Expression Support** - Use pattern matching for flexible event filtering
- **Precise Control** - Include or exclude events based on title text patterns
- **Priority System** - When both filters are specified, allowlist takes precedence

### Filter Duplicate Events

Automatically detect and remove redundant events that appear in multiple calendars:

```yaml
entities:
  - calendar.personal # Events from this calendar are prioritized
  - calendar.family # Duplicates from this calendar will be hidden
filter_duplicates: true
```

- **Smart Prioritization** - When duplicates are found, keeps events from calendars listed first
- **Complete Matching** - Compares event title, times, and location for accurate detection
- **Better Organization** - Creates a cleaner view when subscribing to multiple calendars with overlapping events

### Enhanced Calendar Labels

Calendar labels now support multiple formats for better visual customization:

```yaml
entities:
  - entity: calendar.work
    label: '💻' # Original emoji style
  - entity: calendar.family
    label: 'mdi:account-group' # Material Design Icon
  - entity: calendar.vacation
    label: '/local/icons/beach.png' # Custom image
```

- **Material Design Icons** - Use `mdi:icon-name` to display any Material Design icon
- **Custom Images** - Reference images from your `/local/` directory
- **Emoji & Text** - Original label functionality still supported
- **Automatic Format Detection** - The card detects and renders the appropriate format

### Smart Country Filtering

Enhanced control over country names in location displays with three operating modes:

```yaml
# Option 1: Specify exactly which countries to remove
remove_location_country: 'USA|United States|Canada'

# Option 2: Use built-in country detection (previous behavior)
remove_location_country: true

# Option 3: Keep all country information (new default)
remove_location_country: false
```

- **Extended Parameter** - Now accepts custom country name patterns in addition to boolean values
- **Backward Compatible** - Still supports the previous `true`/`false` options
- **Regular Expression Support** - Match multiple country variations with one pattern
- **Enhanced Flexibility** - Keep international locations intact while simplifying domestic addresses
- **⚠ Default Changed** - Now defaults to `false` for more predictable global behavior

### Customizable Empty Day Styling

Control how days without events appear in your calendar:

```yaml
empty_day_color: '#ff5722' # Use custom color
```

- **Custom Text Color** - Set the perfect color for "No events" messages
- **Theme Integration** - Works with Home Assistant theme variables
- **Enhanced Accessibility** - Better control over contrast ratios

## 🐛 Bug Fixes

- **Fixed Multi-Day Event Time Display** - Multi-day events now correctly show start time when viewing before or on the event's start date
- **Improved Country Detection** - Enhanced location parsing for more reliable country name removal

## Related Issues

This release addresses the following feature requests and bug reports:

- [#32](https://github.com/alexpfau/calendar-card-pro/issues/32) - Event filtering capabilities (requested by @hlymn231)
- [#110](https://github.com/alexpfau/calendar-card-pro/issues/110) - Event filtering capabilities (requested by @tkabt06)
- [#104](https://github.com/alexpfau/calendar-card-pro/issues/104) - Labels for different event types (requested by @AlexanderTurnowsky)
- [#33](https://github.com/alexpfau/calendar-card-pro/issues/33) - Filter duplicate events (requested by @Bastian007)
- [#118](https://github.com/alexpfau/calendar-card-pro/issues/118) - Support for images in labels (requested by @Raznor09)
- [#116](https://github.com/alexpfau/calendar-card-pro/issues/116) - Fixed multi-day event time display and country detection (reported by @roblombardo)

Additional contributions by @netsoft-ruidias who provided proposals and implementation suggestions for filtering features.

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v2.1.2...v2.2.0

Thank you to everyone who contributed feature requests and bug reports that made this release possible!

---

# Calendar Card Pro v2.1.2

This release adds a new layout control feature and fixes several scrollbar-related issues to improve the user experience across different browsers and operating systems.

## 🚀 New Features

### Fixed Height Control

- **Added new `height` parameter**: Complements the existing `max_height` setting to provide greater flexibility in card layout
- **Distinct card height behaviors**:
  - `height` sets an exact size for the card independent of content amount
  - `max_height` allows the card to grow up to a specified limit

## 🐛 Bug Fixes

### Scrollbar and Overflow Improvements

- **Fixed week number pills being cut off**: Resolved an issue where week number pills could be partially hidden when using scrollable cards
- **Improved scrollbar consistency**: Scrollbars now consistently hide by default and only show on hover across all browsers
- **Fixed Chrome/Windows overflow issue**: Prevented unwanted scrollbars from appearing in Chrome on Windows when content doesn't actually overflow
- **Added absorption space**: Added 1px padding to fix edge cases where fractional pixel calculations would cause unnecessary scrolling

## 👤 Contributors

- @eyalgal - Feature request for hiding scrollbars (#112)
- @firstcolle - Feature request for card fixed dimensions (#62)

_This release maintains full compatibility with all existing configurations._

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v2.1.1...v2.1.2

---

# Calendar Card Pro v2.1.1

This maintenance release addresses a few issues related to week numbers display and styling, focusing on edge cases that were discovered after the initial week numbers feature was introduced in v2.1.0.

## 🐛 Bug Fixes

### Week Numbers Display

- **Fixed week number display with specific configurations**: Week numbers now properly appear when using `show_empty_days: false` together with `first_day_of_week: sunday`
- **Improved week boundary detection**: Enhanced algorithm ensures consistent detection even when some days are hidden
- **Fixed alignment issues**: Week number pills are now properly centered within their columns

### Visual Improvements

- **Removed "W" prefix from week numbers**: Creates cleaner appearance and avoids potential translation issues
- **Changed default week number font size**: Now set to 12px (previously 14px) for better visual balance
- **Enhanced week number pill styling**: Fixed proportional scaling with different font sizes to maintain pill shape

## 👤 Contributors

- @ValMarDav - Reported the week number display issue

_This release maintains full compatibility with all existing configurations._

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v2.1.0...v2.1.1

---

# Calendar Card Pro v2.1.0

This release introduces powerful new visual organization features and enhanced calendar controls, making Calendar Card Pro even more flexible for all your calendar management needs.

→→→ Please see the [🆕 What's New in v2.1](https://calendar-card-pro.alexpfau.com/guide/whats-new#v21) page in the documentation for detailed examples of all new features. ←←←

## 🎉 New Features

### Week Numbers & Visual Separators

Calendar Card Pro now provides a sophisticated system for displaying week numbers and visual separators that enhances your calendar's organization and readability.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_4_week_numbers.png" alt="Week Numbers" width="600"><br>

**Key Capabilities**:

- **Week Number Indicators** - Pill-shaped badges showing the current week number (ISO or simple numbering)
- **Day, Week & Month Separators** - Distinct horizontal lines to visually organize your events
- **Visual Hierarchy** - Intelligent precedence system when multiple separators could appear
- **First Day of Week Independence** - Week numbering system works properly regardless of first day setting

### Per-Calendar Event Limits

You can now control how many events are shown from each calendar independently, allowing you to:

- **Prioritize important calendars**: Give more space to your most important calendars
- **Prevent one calendar from overwhelming the view**: Ideal for busy calendars like school schedules
- **Control information density**: Show all family events but only the next work meeting

## Related Issues

This release addresses the following feature requests:

- [#17](https://github.com/alexpfau/calendar-card-pro/issues/17) - Week numbers (requested by @akentner)
- [#72](https://github.com/alexpfau/calendar-card-pro/issues/72) - Configurable separators between weeks and months (requested by @teddybaerd)
- [#73](https://github.com/alexpfau/calendar-card-pro/issues/73) - Different number of events for each calendar (requested by @Jales2)

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v2.0.1...v2.1.0

Thank you to everyone who contributed feature requests and bug reports that made this release possible!

---

# Calendar Card Pro v2.0.1

This maintenance release addresses several issues reported by users after the v2.0.0 release, improving preview functionality, empty days display, scrollbar behavior, and Dutch translations.

## 🐛 Bug Fixes

### Card Preview & Browser Integration

- **Fixed card preview in Add to Dashboard dialog**: Calendar entities are now properly detected and displayed in the card selector preview (#97)
- **Improved scrollbar behavior**: Scrollbars now only appear when `max_height` is explicitly set, avoiding unwanted scrollbars in some browsers

### Calendar Display Enhancements

- **Fixed `start_date` with `show_empty_days`**: Calendar now properly honors the configured start date when showing empty days (#102)
- **Improved empty days generation**: Empty placeholders now consistently use the correct reference date

### Language Improvements

- **Updated Dutch translation**: Improved grammar with proper capitalization for weekday and month names (#99)

## 👤 Contributors

- @Misiu - Reported the scrollbar behavior issue (#97)
- @tkabt06 - Reported and tested the start_date with empty days issue (#102)
- @mhoogenbosch - Provided the Dutch translation improvements (#99)

---

# Calendar Card Pro v2.0.0

This major release completely reimagines Calendar Card Pro with a new architecture, enhanced performance, and numerous new features for customization. Calendar Card Pro v2 brings significant improvements to theme compatibility, visual styling options, and smart data management.

→→→ Please see the [🆕 What's New in v2](https://calendar-card-pro.alexpfau.com/guide/whats-new#v20) page in the documentation for detailed examples of all new features. ←←←

## 🚀 Major Refactoring

### Enhanced Performance

- **Complete Rewrite**: Entirely new rendering engine for better performance
- **Smart Caching**: Intelligent caching reduces API calls and improves load times
- **Progressive Rendering**: Efficiently renders events in small batches to maintain responsiveness
- **Stable DOM Structure**: Consistent structure for better compatibility with other components

### Improved Theme & Card-Mod Compatibility

- **Native Theme Support**: Properly integrates with all Home Assistant themes
- **Standard Card Structure**: Uses standard ha-card structure making card-mod work exactly as it does on Home Assistant's built-in cards

## 🎉 New Features

### Custom Styling Per Calendar

- **Accent Colors**: Assign unique colors to the vertical line for each calendar entity (#19 and #92 by @LiquidPT)
- **Background Colors**: Enable semi-transparent backgrounds matching the accent color
- **Smart Rounded Corners**: Events use rounded corners derived from your theme's card radius
- **Visual Hierarchy**: Instantly distinguish events from different calendars at a glance

  <img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_3_custom_styling.png" alt="Custom Styling" width="600"><br>

### Calendar Labels

- **Custom Calendar Identifiers**: Add emoji or text before event titles (#65, #83, #91)
- **Visual Distinction**: Labels appear before event titles with proper spacing
- **Improved Accessibility**: Distinguish calendars beyond just color coding

### Advanced Display Controls

- **Per-Calendar Settings**: Control which information appears for specific calendars
- **Flexible Configuration**: Show time or location information based on calendar type
- **Simplified Display**: Hide time information for all-day events (#7)

### Custom Start Date

- **Date Selection**: View calendars from any date, not just today (#25, #77)
- **Future Planning**: Create seasonal or special-purpose calendars
- **Flexible Format**: Supports both YYYY-MM-DD and ISO date formats

### Empty Day Display

- **Consistent Layout**: Always display all configured days, even when they have no events (#40)
- **Visual Placeholders**: Clear indication of empty days with checkmark emoji
- **Improved Organization**: Easily see when days have no scheduled events

### Enhanced Past Event Display

- **Visual Distinction**: Past events appear with reduced opacity (60%)
- **Improved All-Day Handling**: Correctly handles multi-day all-day events
- **Smart Detection**: All-day events active today are never marked as "past"

### Fixed Height with Scrolling

- **Size Control**: Limit card height while preserving all events (#62, #51)
- **Automatic Scrolling**: Content scrolls when it exceeds defined height
- **Consistent Layout**: Maintain dashboard aesthetics regardless of event count

### Smarter Caching

- **Navigation-Aware Caching**: Option to preserve cache when switching dashboard views
- **Reduced API Calls**: Minimizes unnecessary API requests
- **Mobile-Friendly**: Better performance and battery life for mobile users

### Enhanced Spacing Controls

- **Fine-Tuned Layout**: Control vertical padding within each event (#11)
- **Day Spacing**: Adjust spacing between different calendar day rows
- **Consistent Naming**: More intuitive parameter names (row_spacing → day_spacing)

### Today's Event Styling with Card-Mod

- **Custom Today Highlighting**: Easily style today's events differently with card-mod (#20)
- **Animation Support**: Create subtle animations for today's events
- **Visual Priority**: Make current day events stand out

## 🛠 Breaking Changes

1. **Parameter Renaming**:
   - `row_spacing` is now `day_spacing` (for clarity)

2. **Split Parameters**:
   - `time_location_icon_size` has been split into separate parameters:
     ```yaml
     time_icon_size: '14px'
     location_icon_size: '14px'
     ```

3. **Card DOM Structure**: Internal structure updates may affect existing card-mod customizations

## 📚 Documentation Updates

- **Reorganized README**: Clearer feature explanations with examples
- **Enhanced Configuration Guide**: Comprehensive parameter documentation
- **New Examples**: Additional configuration examples with screenshots
- **Architecture Documentation**: New developer documentation explaining internal design

## ⚙️ Technical Improvements

- **Modular Architecture**: Completely restructured codebase for maintainability
- **Type Safety**: Enhanced TypeScript interfaces throughout the codebase
- **Styling System**: Improved CSS variable integration with Home Assistant themes
- **Event Processing**: Better handling of multi-day and all-day events
- **Error Handling**: Graceful degradation when calendar data is unavailable

## 🐛 Bug Fixes

- **Multiple Lit Versions**: Fixed issues with multiple versions of Lit being loaded (#74)
- **Title Display**: Card title now always displays even with no events (#70)
- **All-Day Events**: Improved detection and display of all-day events
- **Theme Compatibility**: Fixed inconsistencies with various Home Assistant themes
- **Date Alignment**: Fixed date column alignment issues (#41)

## New Contributors

- @LiquidPT made their first contribution in https://github.com/alexpfau/calendar-card-pro/pull/92

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v1.2.3...v2.0.0

Thank you to everyone who contributed feature requests and bug reports that made this release possible!

---

# Calendar Card Pro v1.2.3

This release enhances several language translations and improves date formatting logic, bringing the total number of supported languages to 24.

## 🌎 Language Enhancements

### Norwegian Language

- **Replaced generic Norwegian (no) with proper language variants**:
  - Added Norwegian Bokmål (nb) (#86)
  - Added Norwegian Nynorsk (nn) (#86)

### Grammatical Improvements

- **Improved Russian translations**: Enhanced grammatical cases for better readability (#87)
- **Improved Ukrainian translations**: Fixed grammatical structure (#88)
- **Improved Polish translations**: Corrected grammar issues (#89)

### Date Format Improvements

- **Updated Hungarian language**:
  - Fixed translation issues (#10)
  - Improved date format logic to use month-day format similar to English

## 📚 Documentation

- Updated README to reflect both Norwegian language variants

## 👤 Contributors

- @grotteru - Improved Norwegian language support
- @jakksoft - Enhanced Russian, Ukrainian, and Polish translations
- @suxlala - Hungarian language fixes
- @alexpfau - Date format improvements and code organization

## 🔭 On the Horizon

A major v2 re-architecture update is in active development and will be released soon. This upcoming version will significantly enhance compatibility with card-mod, provide better integration with custom Home Assistant themes, and establish a solid foundation for implementing new features going forward. Stay tuned for this substantial update!

---

# Calendar Card Pro v1.2.2

This release significantly expands language support by adding five new languages and updating one existing translation, bringing the total supported languages to 23.

## 🌎 Language Enhancements

### New Languages

- **Added Norwegian (NO)**: Complete translation support (#82)
- **Added Chinese Simplified (zh-CN)**: Full translation for Mandarin Chinese users (#80)
- **Added Chinese Traditional (zh-TW)**: Support for Traditional Chinese characters (#79)
- **Added Slovenian (sl)**: Complete translation for Slovenian users (#71)
- **Added Greek (el)**: Full Greek language support (#23)

### Updated Languages

- **Improved Vietnamese (vi)**: Enhanced and corrected Vietnamese translations (#78)

## 📚 Documentation

- Updated README to reflect the expanded language support
- Added all new languages to the supported languages list

## 👤 Contributors

- @grotteru - Added Norwegian translation
- @PATCoder97 - Added Chinese Simplified and Traditional translations, improved Vietnamese translations
- @AdmiralStipe - Added Slovenian translation
- @mefistofelis - Added Greek translation

---

# Calendar Card Pro v1.2.1

This maintenance release addresses two important issues: fixing the event limit functionality and improving Icelandic translations.

## 🐛 Bug Fixes

### Event Limit Functionality

- **Fixed `max_events_to_show` behavior**: Events are now properly limited to the configured maximum number across all days (#64)
- **Improved event filtering logic**: Events are limited at the individual event level rather than entire days

### Language Improvements

- **Updated Icelandic translation**: Fixed issues in Icelandic language support (#68)

## 👤 Contributors

- @bvweerd - Reported the `max_events_to_show` issue
- @russi76 - Provided the Icelandic translation fix

---

# Calendar Card Pro v1.2.0

This release significantly expands Calendar Card Pro with comprehensive multi-language support (now supporting 18 languages), improves date formatting across different language conventions, and fixes important bugs.

## 🎉 New Features

### Expanded Language Support

- **18 languages supported**: Calendar Card Pro now includes translations for 16 languages beyond the original English and German
- **Smart date formatting** by language convention:
  - `day-dot-month` format for German (e.g., "17. Mar")
  - `month-day` format for English (e.g., "Mar 17")
  - `day-month` format for most other languages (e.g., "17 Mar")

## 🐛 Bug Fixes

### Time Format Display Issue

- **Fixed 12/24-hour format**: The `time_24h: false` setting now correctly applies to multi-day events (#28)
- **Consistent time display**: All event types now respect user time format preferences

## 📚 Documentation Updates

- Updated README.md to reflect full language support
- Enhanced CONTRIBUTING.md with clearer guidelines for language contributions
- Added language-specific formatting documentation

## 🌍 Language Contributors

A huge thank you to these contributors who made this multi-language release possible:

- Czech (`cs`) - @jakksoft (#58)
- Danish (`da`) - @hrassel / @dkduck (#15)
- Dutch (`nl`) - @mhoogenbosch (#6)
- Finnish (`fi`) - @Kotikaltsu (#9)
- French (`fr`) - @vincegre (#57)
- Hebrew (`he`) - @Shanksg (#18)
- Hungarian (`hu`) - @suxlala (#10)
- Icelandic (`is`) - @russi76 (#35)
- Italian (`it`) - @papperone (#30)
- Polish (`pl`) - @jakksoft (#34)
- Portuguese (`pt`) - @jakksoft (#56)
- Russian (`ru`) - @andrewjswan (#26)
- Spanish (`es`) - @jakksoft (#54)
- Swedish (`sv`) - @CrallH (#13)
- Ukrainian (`uk`) - @andrewjswan (#24)
- Vietnamese (`vi`) - @PATCoder97 (#61)

## ⚙️ Technical Improvements

- **Enhanced date formatting system**: Added region-sensitive date format rules
- **Improved localization framework**: Updated to support multiple date formatting conventions
- **Consistent naming convention**: Language files follow standard IETF language tags

Want to add your language? See the [Adding Translations](https://calendar-card-pro.alexpfau.com/contributing#adding-translations) section in the documentation.

---

# Calendar Card Pro v1.1.0

## 🎉 New Features

### Automatic Language Detection (#36)

- **System language detection**: Calendar Card Pro now automatically detects and uses your Home Assistant system language
- **Smart language selection** following this priority:
  1. Card configuration (if specified)
  2. Home Assistant system setting (if supported)
  3. English as fallback
- **Region code support**: Recognizes language codes with region specifiers (e.g., "de-DE" will use German)

## 🐛 Bug Fixes

### Multi-day Event Display Issue (#16)

- **Fixed ongoing multi-day events**: Events that started in the past but are still ongoing now properly display in the calendar
- **Improved event filtering logic**: Events are now correctly shown for all days they are active, not just their start day
- **Enhanced context for events**: Added "Ends Today" and "Ends Tomorrow" indicators for better comprehension
- **Consistent display across event types**: Fixed handling of both all-day multi-day events and regular multi-day events with start/end times

## 🌍 Translations

- **New translation keys**:
  - `endsToday`: For events that end on the current day
  - `endsTomorrow`: For events ending the next day

## ⚙️ Technical Improvements

- **Improved language handling**: Updated the Home Assistant interface to include locale properties
- **Enhanced formatting**: Added specialized display functions for different event types
- **Configuration default**: Changed default language constant to properly support auto-detection
- **Debug logging**: Added helpful logs for language detection troubleshooting

## Currently Supported Languages

- English (en)
- German (de)

To add support for additional languages, please consider contributing translations via PR.

---

# Calendar Card Pro v1.0.2

### Bug Fixes

- fix(#28): Resolve all-day event timezone display issues by @alexpfau in https://github.com/alexpfau/calendar-card-pro/pull/39
  - Fixed critical issue where all-day events were displaying on the wrong day for users in timezones west of UTC
  - Implemented timezone-aware handling of all-day events to ensure correct display across all timezones
  - Special thanks to members @kummerr, @ActarusC, and @Twilek-de who helped diagnose and test the fix

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v1.0.0...v1.0.2

---

# Calendar Card Pro v1.0.1

## What's Changed

### Other Changes

- ci: add GitHub Actions workflow for build and lint checks on PRs by @alexpfau in https://github.com/alexpfau/calendar-card-pro/pull/2
- docs: update link to architecture documentation in README by @alexpfau in https://github.com/alexpfau/calendar-card-pro/pull/4
- feat: add issue templates for bug reports and feature requests, add PR template by @alexpfau in https://github.com/alexpfau/calendar-card-pro/pull/5

**Full Changelog**: https://github.com/alexpfau/calendar-card-pro/compare/v1.0.0...v1.0.1

---

# Calendar Card Pro v1.0.0

![Calendar Card Pro Banner](https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/header.png)

I am excited to announce the first public release of **Calendar Card Pro** – a high-performance, beautifully designed calendar card for Home Assistant!

## 🚀 Key Features

- **Sleek & Modern Design** – Clean, visually appealing layout based on Material Design principles
- **Multi-Calendar Support** – Display and style multiple calendars with unique colors
- **Compact & Expandable Views** – Toggle between space-efficient and detailed displays
- **Performance Optimized** – Smart caching, progressive rendering, and minimal API calls
- **Deep Home Assistant Integration** – Theme-aware with native ripple effects
- **Multi-Language Support** – Currently available in English and German
- **Highly Customizable** – Extensive options for colors, fonts, spacing and more

## 🔧 Installation

Available through HACS (recommended) or manual installation:

[![Open in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=alexpfau&repository=calendar-card-pro&category=plugin)

## 📖 Documentation

For complete documentation including configuration options, examples, and customization:

- See the [documentation](https://calendar-card-pro.alexpfau.com/) for detailed usage instructions
- Check out the [Examples](https://calendar-card-pro.alexpfau.com/reference/examples) section for configuration samples

## 🙏 Acknowledgements

Special thanks to:

- **@kdw2060** from the Home Assistant community for the original design inspiration
- Home Assistant's Tile Card for interaction patterns

## 🔮 What's Next?

Development continues with planned features including:

- Enhanced event details
- Visual configuration editor
- Additional language support

Enjoy using Calendar Card Pro in your Home Assistant dashboards!
