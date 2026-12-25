# Year View

A year shows twelve months at once, a row each, as on a year planner on the wall. It suits a big
screen in a hallway or an office, where people look up when the next break is and how far off it is.

## 📅 Twelve Months on One Card

```yaml
type: custom:calendar-card-pro
profiles:
  - name: Family
    calendars:
      - calendar.family
      - calendar.school
view: year
toolbar:
  show: true
```

- **Each row is a month and each column a date,** 1 to 31. The weekday stands in every day, and
  weekends are shaded.
- **The year begins with this month** and runs for twelve. The heading names it, "Dec 2026 – Nov
  2027", ‹ and › turn a whole year, and the home button comes back.
- **It needs a wide card.** From about 600 px a year has room for its 31 days, more with larger text.
- **Every calendar's events are loaded for the whole year** when the card first shows one, and for
  another year when you turn to it.

## 🗓️ Where the Year Begins

A school or a business may plan from another month. `start_month` sets it:

```yaml
view: year
year:
  start_month: 9
```

| Option               | Type             | Default   | Description                                                                                 |
| -------------------- | ---------------- | --------- | ------------------------------------------------------------------------------------------- |
| `year → start_month` | string or number | `current` | `current` for this month, `january` for the calendar year, or a month's number, `1` to `12` |

With a month of its own, the year shown is the one that holds today: with `9`, a card in May shows
last September to August.

## 📏 How Tall It Is

- **Where nothing sets the card's height,** a month is 76 px high and the year about 940 px.
- **With `card_height` or `card_max_height`,** the months grow or shrink to fill it, down to 46 px.
  Where twelve don't fit even then, they are full size and the year scrolls, opening at this month.
- **`event_font_size` scales it all:** with larger text every month grows, and the card needs more
  width before a year fits.

Every option of Year is in the [configuration reference](/reference/configuration#year-options).
