# Usage

Once **Calendar Card Pro** is [installed](/guide/installation), this page takes you from an empty dashboard to a working, customized card.

## 📌 Adding the Card to Your Dashboard

1. **Ensure a Calendar Integration is Set Up**  
   Calendar Card Pro requires at least one `calendar.*` entity in Home Assistant (e.g., **Google Calendar, CalDAV**). To find yours, open **Settings → Devices & Services → Entities** and search for `calendar.`.
2. **Open Your Dashboard for Editing**
   - Navigate to **Home Assistant → Dashboard**
   - Click the three-dot menu (⋮) → **Edit Dashboard**
3. **Add Calendar Card Pro**
   - Click the ➕ **Add Card** button
   - Switch to the **By card** tab, and search for `"Calendar"` or scroll to find `"Calendar Card Pro"`
   - Select the card to open its [visual editor](/features/editor). The preview shows a three-day List with the toolbar and up to three calendars with current or upcoming events, each under a [profile](/features/people) of its own. In a home with no calendar yet, it shows up to three of its [to-do lists](/features/todos) instead
4. **Configure with the Visual Editor**
   - Choose **Quick Setup** in the banner at the top of the editor to start from an [example card](/features/editor#quick-setup) on your own calendars. Where there is no banner, use **More → Start From an Example**
   - **Apply** sets the card up in the editor without saving it. Press Home Assistant's **Save** to put it on the dashboard, then **Done** to leave the dashboard's edit mode
   - To change the card later, edit the dashboard again and choose the card's **Edit**

::: tip Shortcut (Home Assistant 2026.6+)
Choose **By entity** and pick a `calendar.*` entity. Calendar Card Pro appears under **Community** with three starting points, each using the calendar you selected and named in your Home Assistant language:

- **Simple Agenda**: a three-day [List](/features/list-view) without a toolbar. Tap an event for its details or tap elsewhere on the card to open it full size.
- **Two Days by the Hour**: a two-day [Grid](/features/grid-view) from 7 a.m. to 9 p.m., with the toolbar, progress, and day-tap Add on calendars that support it.
- **Everything**: starts in [Month](/features/month-view) and offers every calendar layout in the switcher. The toolbar includes date navigation, the calendar filter, search, Add where available, and Full Size, without Reset or Refresh. [Lanes](/features/lanes) are enabled for List, Day Cards and Grid and can separate calendars as you add them.

**Everything** also suggests up to three available [to-do lists](/features/todos), putting lists with open items first and ordering ties by entity ID. It opens the sidebar where it fits and offers the To-dos view. With no available lists, it stays calendar-only. Each list is a [profile](/features/people) of its own, outside the lanes; to control which tasks appear on the dashboard, change or remove them under **Profiles**. If Home Assistant has exactly one working weather entity (one that is not unavailable or unknown), **Two Days by the Hour** and **Everything** add a [forecast](/features/weather) in List, Day Cards and Grid. Everything's starting Month view does not show that forecast.

Pick a `todo.*` entity instead and Calendar Card Pro offers the list under a profile of its own, even while the list is unavailable:

- **To-dos**: the list alone, which the card shows as its [To-dos view](/features/todos#a-card-of-to-do-lists-alone), with the toolbar.
- **To-dos & Calendars**: a three-day [List](/features/list-view) of up to three calendars, chosen as the **By card** preview chooses them, with the toolbar. The list's dated to-dos show on their days; the list opens in the sidebar where it fits, and the card offers the To-dos view. It is offered only where Home Assistant has an available calendar.

Selecting a starter puts it straight on the dashboard. Use the card's **Edit** to add calendars or choose **More → Start From an Example** for more [Example Stories](/reference/examples). The picker shows the same configuration the dashboard gets, but its narrow tile can crop the Grid and shows the Narrow Month. Toolbar actions and event editing are available on the dashboard; editing depends on what the calendar integration supports.
:::

## 🚀 Your First Card

If you prefer YAML — or want to see what the editor is producing — this is a **complete, working configuration**. Replace `calendar.family` with one of your own `calendar.*` entities, then paste it into the card's YAML editor, which **Show code editor** opens at the bottom of the card's dialog:

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
days_to_show: 3
show_location: false
show_month: false
tap_action:
  action: overlay
agenda:
  list:
    columns: auto
```

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_1_basic_native.png" alt="Basic Configuration" width="600">

A tap on an event opens it, and a tap anywhere else on the card, a date included, opens it [full size](/features/actions#opening-the-card-full-size), on the week ahead. On a wide card, `columns: auto` lets the days run on in a [second column](/features/list-view#list-in-columns).

The calendar sits under a [profile](/features/people), the card's way of saying whose it is. On a card with two or more profiles, each event's title starts with its profile's avatar, its initials unless the profile has a `person` or an `avatar`; write `show_avatar: false` on a calendar to leave the avatar out there, and a [label](/features/core-settings#choosing-how-a-label-is-read) on the calendar still shows.

::: info Reading Examples in These Docs
Configuration snippets on the feature pages usually show **only the options being discussed**, so the relevant option is easy to spot. To use one, add it to a card that already has `type:` and `profiles:` — like the one above.
:::

## ⚙️ Customizing the Card

Calendar Card Pro offers two ways to customize your card, and both edit the same configuration:

1. **[Visual Editor](/features/editor) (Recommended)**
   - An overview holds the essentials and opens a page for each part of the card, and a search box finds any option by its label or YAML key
   - Changes are previewed in real time
   - Smart validation prevents configuration errors

2. **YAML Configuration (Advanced)**
   - In Home Assistant's card editor, select **Show code editor** to see and edit the card's YAML
   - Use it for advanced customization or automation, or to paste a snippet from these docs

The feature pages explain what each feature does and show it at work. [Configuration Options](/reference/configuration) is the complete reference: every option, with its type and default.

## 🚀 Next Steps

- **Start From an Example Story** - [Example Stories](/reference/examples) are complete cards, each built for one place in a home. Pick the closest and adapt it:
  - [Small Card, Big Picture](/guide/small-card-big-picture) - three days in a column of a dashboard you have, opening full size on the weeks ahead
  - [Family Hub](/guide/family-calendar) - the whole family's week and to-dos on a wall tablet, a lane per person, with the same card on a phone, and [today and tomorrow by the hour](/guide/family-calendar#today-tomorrow-by-the-hour) as a variation
  - [Compact Phone Agenda](/guide/now-and-next) - a small phone tile that expands on tap
  - [Hallway Agenda](/guide/one-calendar-many-purposes) - a short hallway list, with mixed calendars split into blocks with their own filters
  - [Chores & Shopping](/guide/chores-and-shopping) - the household's to-do lists on a card of their own, for a kitchen tablet and a phone at the store
  - [Birthdays & Holidays](/guide/birthdays-and-holidays) and [Bin Day](/guide/bin-day) - what is coming up, and which bin goes out next
  - [Year on the Wall](/guide/year-on-the-wall) - twelve months at once on a hallway screen, with trips, birthdays and school breaks
  - [House Log](/guide/house-log) - a log of household jobs, newest first, each with how long ago it was
- **Learn a Feature** - [Calendars](/features/core-settings), [Layout & Appearance](/features/layout-appearance) and [Event Content](/features/event-content) cover the options most people reach for first. From there, add [weather forecasts](/features/weather), filter events with [blocklists and allowlists](/features/filtering), or set up [tap and hold actions](/features/actions)
- **Use the Card on the Dashboard** - The [header toolbar](/features/header-toolbar) with its [date navigation](/features/header-toolbar#paging-through-dates), [calendar filter](/features/header-toolbar#showing-hiding-calendars), layout switcher and add-event button, and [the event popover](/features/actions#tapping-an-event) a tap on an event opens
- **Get Involved** - See [Contributing & Roadmap](/contributing) to report a bug, translate the card, contribute code or see where plans are tracked
