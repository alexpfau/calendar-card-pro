# Weather Integration

The forecast beside your days, beside your events, or both: does the walk to the dentist need an umbrella?

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_weather_v5.png" alt="A four-day list card with a weather icon and high temperature under each date and the forecast temperature beside each event" width="600"><br>

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - calendars:
      - calendar.family
weather_entity: weather.home
agenda:
  weather:
    position: both
```

Name the weather entity once, and give each layout that should show it a `weather` of its own. In the visual editor,
Agenda, Grid and Month each have a **Weather** page.

## 🗺️ Weather Per Layout

```yaml
view: time_grid
weather_entity: weather.home
time_grid:
  weather:
    position: date
    date:
      show_low_temp: true
agenda:
  list:
    weather:
      position: event # in the List, and not in Day Cards
```

| Layout          | `date`               | `event`                                                                                |
| --------------- | -------------------- | -------------------------------------------------------------------------------------- |
| List            | Under the date       | At the end of the title's line, or [on a line of its own](#weather-in-the-list-layout) |
| Day Cards, Grid | In the day's heading | [On a line of its own](#weather-in-the-column-layout)                                  |
| Month           | -                    | In its lists: the day's list and the [Day Panel](/features/month-view#the-day-panel)   |
| Summary, Year   | -                    | -                                                                                      |

Day Cards and Grid turn into a List on a card too narrow for them, so give the List a `weather` too. Grid's Day draws
no `date` weather, with or without [lanes](/features/lanes), so the day's date takes no row of its own; its events keep
their `event` weather.

There is no line for the whole card: a `weather` at the top level is
[the old way to write it](/reference/configuration#older-lines).

## ⚙️ Weather Configuration Options

The first is for the whole card, and the others go under `weather` in a layout.

| Option               | Type   | Default | Description                       |
| -------------------- | ------ | ------- | --------------------------------- |
| `weather_entity`     | string | -       | The Home Assistant weather entity |
| `weather → position` | string | `none`  | `none`, `date`, `event` or `both` |

Under `weather → date`:

| Option               | Type    | Default                     | Description                                                           |
| -------------------- | ------- | --------------------------- | --------------------------------------------------------------------- |
| `show_conditions`    | boolean | `true`                      | The icon                                                              |
| `show_high_temp`     | boolean | `true`                      | The day's high                                                        |
| `show_low_temp`      | boolean | `false`                     | The day's low. On a day that shows its UV index, that takes its place |
| `show_uv_index`      | boolean | `false`                     | The UV index                                                          |
| `uv_index_threshold` | number  | `0`                         | Show it only from this value on                                       |
| `icon_size`          | string  | `14px`                      | Size of the icon                                                      |
| `font_size`          | string  | `12px`                      | Size of the text                                                      |
| `color`              | string  | `var(--primary-text-color)` | Color of both                                                         |

Under `weather → event`:

| Option                    | Type    | Default                       | Description                                                                              |
| ------------------------- | ------- | ----------------------------- | ---------------------------------------------------------------------------------------- |
| `show_conditions`         | boolean | `true`                        | The icon. On a line of its own, the icon is always there, and this adds it in words      |
| `show_temp`               | boolean | `true`                        | The temperature                                                                          |
| `show_uv_index`           | boolean | `false`                       | The UV index                                                                             |
| `uv_index_threshold`      | number  | `0`                           | Show it only from this value on                                                          |
| `daily_forecast_fallback` | boolean | `true`                        | Use the day's forecast where there is none for the hour                                  |
| `own_line`                | boolean | `false`                       | In a List: a line of its own under the time                                              |
| `max_lines`               | number  | `0`                           | Most lines for the words; `0` for no limit                                               |
| `icon_size`               | string  | `14px`                        | Size of the icon                                                                         |
| `font_size`               | string  | `12px`                        | Size of the text                                                                         |
| `color`                   | string  | `var(--secondary-text-color)` | Color of both. `accent` takes the event's, which is the default where `event_color` does |

## 📍 Weather Display Positions

The forecast can stand in two places, or in both.

- **Beside a date** is the forecast for the day.
- **Beside an event** is the one for the hour it begins, or the nearest hour of that day the forecast has. An all-day event has the day's, and an event that is over has none.
- **A moon** stands for an hour of the night, 18:00 to 6:00 unless your weather service says so itself. A day's forecast has one only if your weather service sends it.

::: info How Far Forecasts Reach
Most weather services know the hours of about two days and the days of about a week. Later events in that week have the day's
forecast, unless you write `daily_forecast_fallback: false`, and later ones have none.
:::

## 📋 Weather in the List Layout

`own_line` gives an event's forecast the line under its time, with the weather in words:

```yaml
agenda:
  list:
    weather:
      position: event
      event:
        own_line: true
```

## 🧭 Weather in the Column Layout

In Day Cards and Grid, an event's forecast is always on a line of its own: "21° · UV4 · Partly cloudy". In Grid, all-day
events have none.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_column_weather.png" alt="Weather on both the day header and each event in column view"><br>

The words need room. `show_conditions: false` leaves them out and keeps the icon, and `max_lines: 1` cuts them:

```yaml
agenda:
  day_cards:
    weather:
      position: event
      event:
        max_lines: 1
```

## 🌤️ Weather in the Grid Layout

Above the hours, each day has its forecast beside the date:

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_grid_weather.png" alt="Weather on the day headers of a four-day grid card"><br>

```yaml
time_grid:
  weather:
    position: date
    date:
      show_low_temp: true
```

## 🌂 Turning Weather Off for One Calendar

Indoors it doesn't matter. `show_weather: false` leaves the forecast out beside one calendar's events:

```yaml
profiles:
  - calendars:
      - calendar.family
      - entity: calendar.work
        show_weather: false
```

The forecast beside the dates stays. It counts for each entry of a calendar you list twice, and an event in several calendars
follows the one listed first.

## 🔄 When the Forecast Stops Updating

The card dims its forecasts after 2 hours without an update of the hours, or 48 without one of the days. If a forecast is still missing half an
hour after Home Assistant started, load the dashboard again.

**→ [Weather in the configuration reference](/reference/configuration#weather)**
