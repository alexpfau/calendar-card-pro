# Year on the Wall

An invented family with two children at school has a screen in the hallway that answers what everybody asks on the way out: when is the next break, whose birthday comes first, and how long until the trip to the coast? It shows the next twelve months at once, as a paper planner does, and leaves the everyday appointments to the other layouts.

## 📋 Copy the Card

Replace the `calendar.*` ids with your own calendars. `sources` names the profiles the year is for, by their `id`, so rename those together.

```yaml
type: custom:calendar-card-pro
config_version: 8
title: Our Year
view: year
toolbar:
  show: true
  reset: true
year:
  mode: planner
  planner:
    scroll: 'off' # all twelve months in view
  sources:
    - trips
    - birthdays
    - school
    - holidays
profiles:
  - id: trips
    name: Trips
    color: '#03a9f4'
    avatar: mdi:bag-suitcase
    calendars:
      - calendar.trips
  - id: birthdays
    name: Birthdays
    color: '#f06292'
    avatar: 🎂
    calendars:
      - calendar.birthdays
  - id: school
    name: School Breaks
    color: '#b388ff'
    avatar: mdi:school
    calendars:
      - entity: calendar.school_breaks
        day_tint: true
  - id: holidays
    name: Holidays
    color: '#26a69a'
    avatar: mdi:party-popper
    calendars:
      - entity: calendar.holidays
        day_tint: true
  - id: family
    name: Family
    color: '#ffb74d'
    avatar: mdi:home-heart
    calendars:
      - calendar.family
```

::: tip Build It in the Editor
[Quick Setup](/features/editor#quick-setup) in the visual editor builds this card on your own calendars. It asks how the screen hangs, which twelve months to show and which calendars the year is for. It does not shade a calendar's days: turn on **Shade Its Days** on the page of a calendar that holds breaks or holidays.
:::

## 🖥️ Across or Upright

This card is for a screen that hangs across: `mode: planner` gives each month a row and each date a column, so a trip reads from left to right. `scroll: 'off'` fits all twelve rows into the card, where the planner would otherwise keep roomier rows, about nine months on a wall tablet, and scroll to the rest. See [All Twelve Months at Once](/features/year-view#all-twelve-months-at-once).

A screen that hangs upright suits months as columns, with the days running down. These lines take the place of `mode` and `planner`:

```yaml
year:
  mode: month_columns
  month_columns:
    months: 12
```

A month takes about 96 px at the least, so all twelve stand side by side from about 1,200 px of card width. A narrower screen shows as many as fit, nine or ten on one of 1,080 px, and you swipe to the rest. See [Months Side by Side](/features/year-view#months-side-by-side).

On a phone, the card opens in [a list of dates](/features/year-view#a-year-as-a-list-of-dates) in the planner's place, where viewers can still pick [the planner, which then scrolls sideways](/features/year-view#on-a-narrow-card). Months as columns show two or three at a time.

## 🗓️ Which Twelve Months

Without another line the year begins with this month, so in December the wall already shows next summer. For the calendar year, January to December, add `start_month`:

```yaml
year:
  mode: planner
  start_month: january
```

See [Where the Year Begins](/features/year-view#where-the-year-begins).

## 🧩 How It Works

- **The year leaves out what fills every week.** `sources` names four of the five profiles. `calendar.family` holds the everyday plans, which Agenda, Grid and Month still show, one press away in the layout switcher. See [Which Calendars a Year Shows](/features/year-view#which-calendars-a-year-shows).
- **Breaks and holidays lie behind the rest.** `day_tint: true` shades their days, so a trip in the summer break has the row to itself. See [School Breaks Behind the Rest](/features/year-view#school-breaks-behind-the-rest).
- **Only what lasts a day is drawn.** A dentist's appointment in the trips calendar would not appear, but a press on its day shows it.
- **`reset: true`** brings the year back with one press after someone looked at another layout.

## 🎛️ Adapt It

- **Fill the screen.** Put the card alone on a dashboard view of type **Panel**, where the year takes the whole height. See [How Tall It Is](/features/year-view#how-tall-it-is).
- **Go back by itself.** `idle_return` brings back the year once nobody has touched the screen for a while. With `devices: all` phones that show this card go back too:

  ```yaml
  idle_return:
    minutes: 5
    devices: all
  ```

  To leave the phones out, name the screen instead. See [Returning to the Start by Itself](/features/header-toolbar#returning-to-the-start-by-itself).

- **In an office** the same card shows who is away: a profile for each person with their vacation calendar, and the public holidays shaded.

## 📚 Next Steps

- [Year](/features/year-view) — every option of the year, and what a press on it does
- [Family Hub](/guide/family-calendar) — a wall for this week rather than this year
- [Birthdays & Holidays](/guide/birthdays-and-holidays) — the next two months of the same dates as a list
- [Configuration Reference](/reference/configuration#year) — the complete option table
