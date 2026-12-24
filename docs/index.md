---
layout: home

hero:
  name: Calendar Card Pro
  text: A calendar card for Home Assistant
  tagline: Four layouts and your to-do lists, from a few lines on a phone to the whole family's week on a wall tablet, set up in the visual editor.
  image:
    light: https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/header_landing.png
    dark: https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/header_landing_dark.png
    alt: "Calendar Card Pro, events and to-dos for Home Assistant: three days of a family's week in grid view beside the to-do sidebar's Today view, with what is overdue, due today and coming up, dated to-dos such as posting the parcel among the events, under a toolbar whose switcher offers List, Columns, Grid, Month and To-dos"
  actions:
    - theme: brand
      text: Get started
      link: /guide/installation
    - theme: alt
      text: See example stories
      link: /reference/examples
    - theme: alt
      text: Configuration reference
      link: /reference/configuration
    - theme: alt
      text: View on GitHub
      link: https://github.com/alexpfau/calendar-card-pro
---

<script setup>
import { onMounted, ref } from 'vue'

// The page is prerendered with the narrow set; a desktop-sized window switches to the wide one.
const size = ref('narrow')
onMounted(() => {
  if (window.matchMedia('(min-width: 960px)').matches) size.value = 'wide'
})
</script>

## 🗓️ Every Layout, One Card

The same calendars and [to-do lists](/features/todos) in every layout. Pick one, or let the
[toolbar](/features/header-toolbar) switch between them and the To-dos view: on a narrow card, in one column of a Sections dashboard or on a phone, and on a wide
one, from two columns to a wall tablet.

<div class="showcase">
<div class="showcase-tabs" role="tablist" aria-label="Card size">
<button role="tab" :aria-selected="size === 'narrow'" :class="{ on: size === 'narrow' }" @click="size = 'narrow'">📱 Narrow card</button>
<button role="tab" :aria-selected="size === 'wide'" :class="{ on: size === 'wide' }" @click="size = 'wide'">🖥️ Wide card</button>
</div>
<p class="showcase-hint">The same card at two sizes: switch to see how it adapts.</p>
<div v-show="size === 'narrow'" class="showcase-grid narrow">
<figure>
<img class="light-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_list_narrow.png" alt="A narrow list card for Wednesday, October 21: Ben's business trip and the compost collection all day, Anna at the office now, coffee with Jana at 16:00 and Pilates at 19:00, each with the face of whose it is" width="380">
<img class="dark-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_list_narrow_dark.png" alt="A narrow list card for Wednesday, October 21: Ben's business trip and the compost collection all day, Anna at the office now, coffee with Jana at 16:00 and Pilates at 19:00, each with the face of whose it is" width="380">
<figcaption><b>List</b> · what is next, in a few lines</figcaption>
</figure>
<figure>
<img class="light-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_list_toolbar_narrow.png" alt="The same card with its toolbar: a layout switcher with To-dos beside it, then October 2026 with arrows and a home button, and Wednesday and Thursday listed beneath, each date with its forecast, with to-dos such as changing the bed linen at 16:00 and watering the plants on a line among the events" width="380">
<img class="dark-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_list_toolbar_narrow_dark.png" alt="The same card with its toolbar: a layout switcher with To-dos beside it, then October 2026 with arrows and a home button, and Wednesday and Thursday listed beneath, each date with its forecast, with to-dos such as changing the bed linen at 16:00 and watering the plants on a line among the events" width="380">
<figcaption><b>List with the toolbar</b> · page through the days</figcaption>
</figure>
<figure>
<img class="light-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_grid_narrow.png" alt="The same narrow card as a grid: Wednesday and Thursday against the hours from 7 to 22, the business trip and the bin collections above them and +3 more for the rest of each day's plans and to-dos, each event as long as it runs and a line at the current time" width="380">
<img class="dark-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_grid_narrow_dark.png" alt="The same narrow card as a grid: Wednesday and Thursday against the hours from 7 to 22, the business trip and the bin collections above them and +3 more for the rest of each day's plans and to-dos, each event as long as it runs and a line at the current time" width="380">
<figcaption><b>Grid</b> · the day on an hour axis</figcaption>
</figure>
<figure>
<img class="light-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_month_narrow_v7.png" alt="The same narrow card as a month: six weeks with colored segments under each day for its events and to-dos, today highlighted, and Wednesday's events and to-dos listed beneath" width="380">
<img class="dark-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_month_narrow_v7_dark.png" alt="The same narrow card as a month: six weeks with colored segments under each day for its events and to-dos, today highlighted, and Wednesday's events and to-dos listed beneath" width="380">
<figcaption><b>Month</b> · the month, and the day beneath</figcaption>
</figure>
<figure>
<img class="light-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_todos_narrow.png" alt="The same narrow card in the To-dos view: All, with a card for each list, Anna's with her face and an overdue invoice, Ben's, the household's and the shopping list, each to-do with a circle to check it off and its due day where it has one" width="380">
<img class="dark-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_todos_narrow_dark.png" alt="The same narrow card in the To-dos view: All, with a card for each list, Anna's with her face and an overdue invoice, Ben's, the household's and the shopping list, each to-do with a circle to check it off and its due day where it has one" width="380">
<figcaption><b>To-dos</b> · every list, ready to check off</figcaption>
</figure>
</div>
<div v-show="size === 'wide'" class="showcase-grid wide">
<figure>
<img class="light-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_columns_medium.png" alt="Columns on a card two sections wide: Wednesday to Saturday side by side, each day's events and to-dos on a line down its column under its date and forecast, with a count of 2 overdue to-dos on Wednesday" width="1100">
<img class="dark-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_columns_medium_dark.png" alt="Columns on a card two sections wide: Wednesday to Saturday side by side, each day's events and to-dos on a line down its column under its date and forecast, with a count of 2 overdue to-dos on Wednesday" width="1100">
<figcaption><b>Columns</b> · the days side by side, a line through each</figcaption>
</figure>
<figure>
<img class="light-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_columns_sidebar_wide.png" alt="A wide card with the to-do sidebar open beside Columns: under Lists, a row of avatars for All, Anna, Ben, Household and Shopping, with Shopping pressed, the others gray and its five to-dos listed below, and Wednesday to Friday beside them, each day's to-dos among its events on the line down its column" width="1100">
<img class="dark-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_columns_sidebar_wide_dark.png" alt="A wide card with the to-do sidebar open beside Columns: under Lists, a row of avatars for All, Anna, Ben, Household and Shopping, with Shopping pressed, the others gray and its five to-dos listed below, and Wednesday to Friday beside them, each day's to-dos among its events on the line down its column" width="1100">
<figcaption><b>The to-do sidebar</b> · every list, or one at a time, beside the days</figcaption>
</figure>
<figure>
<img class="light-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_grid_wide.png" alt="A wide grid: the to-do sidebar with each person's list beside the family's week from Wednesday to Monday on an hour axis, a switcher offering List, Columns, Grid, Month and To-dos, all-day plans and dated to-dos such as wrapping Tom's present above the hours, and shared plans in gold with the faces of everyone in them" width="1100">
<img class="dark-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_grid_wide_dark.png" alt="A wide grid: the to-do sidebar with each person's list beside the family's week from Wednesday to Monday on an hour axis, a switcher offering List, Columns, Grid, Month and To-dos, all-day plans and dated to-dos such as wrapping Tom's present above the hours, and shared plans in gold with the faces of everyone in them" width="1100">
<figcaption><b>Grid</b> · a family's week and to-dos, hour by hour</figcaption>
</figure>
<figure>
<img class="light-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_profiles_wide.png" alt="The coffee shop's tablet after a press on Only beside Elif in the calendar filter: Wednesday to Sunday with just her shifts and the party set-up she shares with Kofi, both their initials on it, every name button but hers gray, and that one to-do in the sidebar" width="1100">
<img class="dark-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_profiles_wide_dark.png" alt="The coffee shop's tablet after a press on Only beside Elif in the calendar filter: Wednesday to Sunday with just her shifts and the party set-up she shares with Kofi, both their initials on it, every name button but hers gray, and that one to-do in the sidebar" width="1100">
<figcaption><b>Profiles</b> · who does what, and <b>Only</b> in the calendar filter shows one person's part</figcaption>
</figure>
<figure>
<img class="light-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_month_wide_v7.png" alt="A wide month beside the to-do sidebar: October 2026 in six weeks, a count of 2 overdue to-dos on today, multi-day plans such as a business trip and a weekend at the lake as bars across the days, the rest as lines, and +N more where a day is full" width="1100">
<img class="dark-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_month_wide_v7_dark.png" alt="A wide month beside the to-do sidebar: October 2026 in six weeks, a count of 2 overdue to-dos on today, multi-day plans such as a business trip and a weekend at the lake as bars across the days, the rest as lines, and +N more where a day is full" width="1100">
<figcaption><b>Month</b> · six weeks at a glance</figcaption>
</figure>
<figure>
<img class="light-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_todos_wide.png" alt="The To-dos view on a wide card: a rail with the Today, Scheduled, All and Completed tiles above My Lists, and a card for each list, Anna's with an overdue invoice, Ben's, the household's and the shopping list" width="1100">
<img class="dark-only" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_todos_wide_dark.png" alt="The To-dos view on a wide card: a rail with the Today, Scheduled, All and Completed tiles above My Lists, and a card for each list, Anna's with an overdue invoice, Ben's, the household's and the shopping list" width="1100">
<figcaption><b>To-dos</b> · the lists, with a rail beside them</figcaption>
</figure>
</div>
</div>

Each layout has a page of its own: [List](/features/list-view), [Columns](/features/column-view),
[Grid](/features/grid-view) and [Month](/features/month-view), with its
[narrow form](/features/month-view#the-narrow-month). [To-dos](/features/todos) covers the lists, the
sidebar and the To-dos view, and [Profiles](/features/people) who owns each calendar and list, and who is assigned each
to-do.

## 🎬 See It Move

The same card on a phone and on a wall tablet: to-dos on the day line and in the To-dos view,
paging through the days, switching layouts, the to-do sidebar swiped to Today, an event and a
day's "+N more", in 30 seconds.

<video class="clip" src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_tour.mp4" poster="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/showcase_tour_poster.jpg" width="800" height="612" loop muted playsinline controls preload="metadata" aria-label="The narrow card shows List with the day's to-dos on its line, opens the To-dos view on All and goes back, pages ahead and back to today, switches to Grid and to Month from the Layout menu and picks Friday to list its events and to-dos, then Wednesday again, and goes back to List; then the wide card, with the to-do sidebar on Lists beside the week, swipes the sidebar to Today, opens Party at Tom's in its popover, switches from Grid to Columns and to Month, opens Thursday's +5 more with its events and to-dos, and goes back to Grid and the sidebar's Lists"></video>

<style>
.showcase-tabs {
  display: flex;
  width: fit-content;
  margin: 24px auto 8px;
  padding: 4px;
  border: 1px solid var(--vp-c-brand-1);
  border-radius: 999px;
  background: var(--vp-c-bg-soft);
}
.showcase-tabs button {
  padding: 10px 26px;
  border-radius: 999px;
  font-size: 17px;
  font-weight: 600;
  color: var(--vp-c-text-1);
}
.showcase-tabs button:hover:not(.on) { background: var(--vp-c-default-soft); }
@media (max-width: 639px) {
  .showcase-tabs button { padding: 8px 16px; font-size: 15px; white-space: nowrap; }
}
.showcase-tabs button.on {
  background: var(--vp-c-brand-1);
  color: var(--vp-c-white);
}
.showcase-hint {
  margin: 0 0 20px;
  text-align: center;
  font-size: 14px;
  color: var(--vp-c-text-2);
}
.showcase-grid { display: grid; gap: 24px; align-items: start; }
.showcase-grid.narrow { grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); }
.showcase-grid figure { margin: 0; }
.showcase-grid img { display: block; width: 100%; max-width: 100%; height: auto; }
.showcase-grid figcaption { margin-top: 6px; font-size: 14px; color: var(--vp-c-text-2); }
.showcase-grid .dark-only, .dark .showcase-grid .light-only { display: none; }
.dark .showcase-grid .dark-only { display: block; }
</style>

## 🔍 About

**Calendar Card Pro** is a calendar card for Home Assistant that you can work with right on the dashboard. It shows your events in **four layouts**, puts your **to-do lists** beside them, has a **toolbar** to page through the dates and switch between them, and lets you **open, add and edit events** in a popover of its own.

**Calendar Card Pro** was inspired by a beautiful [calendar design using button-card and Hass calendar add-on](https://community.home-assistant.io/t/calendar-add-on-some-calendar-designs/385790) shared in the Home Assistant community. While the original design was visually stunning, implementing it with **button-card** and **card-mod** led to **performance issues**.

This motivated me to create a **dedicated calendar card**.

## ✨ Features

- 🗓️ **[Four Layouts & a To-dos View](/features/layouts)** – Stack the days as an agenda, lay them [side by side](/features/column-view), draw them [hour by hour](/features/grid-view), each event sized by how long it runs, show [the whole month](/features/month-view), or work through [your to-do lists](/features/todos#the-to-dos-view).
- ☑️ **To-do Lists Beside Your Events** – Put Home Assistant's [to-do lists](/features/todos) on the card, each dated to-do [on its day](/features/todos#on-calendar-days) and in [a sidebar](/features/todos#the-sidebar), to add, check off, edit and move as each list allows, with [a list under a person's profile](/features/todos#putting-a-list-with-a-calendar) taking their face and color.
- 🧰 **A Toolbar on the Card** – [Page through the dates, switch layouts, show or hide each calendar and list, and refresh](/features/header-toolbar), each device remembering its layout and which calendars it shows.
- ✏️ **Add & Edit Events** – Open, add, edit and delete events from the card in [its own popover](/features/actions#the-event-popover), as far as each calendar allows.
- 🪪 **Profiles & Who Does What** – Put each person's or place's [calendars and lists under a profile](/features/people), for one color, one face and one button that shows or hides them all, [assign to-dos to one or several people](/features/todos#assignees-priority), and press [Only](/features/header-toolbar#showing-one-profile-with-only) beside a name in the calendar filter to see that person's part alone.
- ✅ **Many Calendars, One Card** – Each with its own filters, and an event on several calendars [merged into one](/features/filtering#labeling-coloring-shared-events) with its profiles' faces on it.
- ⚙️ **Visual Editor** – Set the card up in the UI, with a [search box](/features/editor#search) that finds any setting by name or YAML key.
- 🌦️ **Weather** – [Forecasts](/features/weather) in the date column or beside each event.
- 🎨 **Fits Your Theme** – Follows your Home Assistant theme and its primary color, with [custom properties](/features/theming) for finer styling.
- ⚡ **Optimized Performance** – Cached events on screen the moment a dashboard opens, every calendar loaded in parallel, and the visual editor downloaded only when you open it.
- 🌍 **Multi-Language Support** – [Available in 41 languages](/contributing#adding-translations), with the visual editor in 15. Community contributions welcome!

## 🔗 Requirements

**Calendar Card Pro** needs at least one **calendar entity** or **to-do list** in Home Assistant. Calendars come from any integration that creates `calendar.*` entities, such as Local Calendar, Google Calendar or CalDAV. Whether you can add, edit and delete events from the card depends on the calendar's integration and on the event itself; [Editing & Deleting Events](/features/actions#editing-deleting-events) has the details.

**To-do lists** come from any integration that creates `todo.*` entities, such as Local To-do or Shopping List, and show beside the calendars or on a card of their own from Home Assistant 2023.12. From 2024.1 you can change them from the card, as far as each list's integration allows. Assigning a to-do to someone needs a list whose integration keeps notes, such as Local To-do, Google Tasks or Todoist; a Shopping List keeps none. [To-dos](/features/todos) has the details.
