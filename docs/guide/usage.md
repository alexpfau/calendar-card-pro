# Usage

Once **Calendar Card Pro** is [installed](/guide/installation), this page takes you from an empty dashboard to a working, customized card.

## 📌 Adding the Card to Your Dashboard

You need a calendar in Home Assistant and a dashboard you can edit.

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
Choose **By entity** and pick a calendar. Under **Community** there are three finished cards with it, and one press puts it on the dashboard:

- **Simple Agenda**: a three-day [List](/features/list-view). A press opens it full size.
- **Two Days by the Hour**: a two-day [Grid](/features/grid-view) with the toolbar.
- **Everything**: starts in [Month](/features/month-view), with every layout, [lanes](/features/lanes) and up to three of your [to-do lists](/features/todos).

If you pick a to-do list, there are two: **To-dos**, the list alone, and **To-dos & Calendars**, with up to three of your calendars. Use the card's **Edit** afterward to change anything.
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
  mode: column_list
  scroll: 'off'
```

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_1_basic_native.png" alt="Basic Configuration" width="600">

It is plainer than what the editor starts with, which has a toolbar too. A tap on an event opens it, and a tap anywhere else on the card, a date included, opens it [full size](/features/actions#opening-the-card-full-size), on the week ahead. On a wide card, `mode: column_list` lets the days run on in a [second column](/features/column-list). `scroll: 'off'` ends the card with its three days, however tall those are. Without it, the card has [a height by itself](/features/layout-appearance#without-a-height) and scrolls on.

The calendar is under a [profile](/features/people), which says whose it is. Give it a `name`, a `color` or a `person`, and add a profile for everybody else. `config_version: 8` says how the card reads its YAML, so [keep it on every card](/reference/configuration#why-every-card-says-8).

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
