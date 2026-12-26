# Templates for Titles & Calendar Colors

Use [Home Assistant templates](https://www.home-assistant.io/docs/configuration/templating/) to show live data in the card title or change a calendar's colors with the time or an entity's state. No separate option enables this: a supported value containing `{{` or `{%` is a template, and every other value is used as written.

## 🏷️ Dynamic Titles

The `title` option can show a date, an entity's state, or any other text Home Assistant can render.

```yaml
title: "{{ now().strftime('%-d %B %Y') }}" # 14 March 2025
```

| Option  | Type   | Default | Description                                                                                  |
| ------- | ------ | ------- | -------------------------------------------------------------------------------------------- |
| `title` | string | -       | The card's heading. A value containing `{{` or `{%` is rendered as a Home Assistant template |

With the [header toolbar](/features/header-toolbar) shown, the title is the small label over the month, and a template works there the same way.

## 🧩 What You Can Do With It

A few titles to copy:

- **Show the current date or time**

  ```yaml
  title: "{{ now().strftime('%A, %-d %B') }}" # Friday, 14 March
  ```

- **Show a sensor value**

  ```yaml
  title: 'Calendar — {{ states("sensor.outside_temperature") }}°C'
  ```

- **Change the title conditionally**

  ```yaml
  title: >-
    {% if is_state('binary_sensor.workday_sensor', 'on') %}
      Work Week
    {% else %}
      Weekend
    {% endif %}
  ```

- **Show the next event's title**

  ```yaml
  title: '{{ state_attr("calendar.family", "message") or "Nothing scheduled" }}'
  ```

  A calendar entity's `message` attribute is the title of the event under way, or of the next one if none is. It comes from Home Assistant's calendar entity, not from this card, so it ignores the card's `start_date` and filters and may name an event the card does not show.

::: tip Test Your Template First
Test a template in **Settings → Tools → Template** (**Developer Tools** before Home Assistant 2026.8, in the sidebar before 2026.2) first. For a color, check that the result is a CSS color.
:::

## 🎨 Dynamic Calendar Colors

A calendar's `color` changes its event accents and `label_icon_color` tints its icon label; a
[profile's](/features/people) `color` takes a template too, for its chip, avatar and every
calendar under it that sets none. This example highlights the bin calendar's label on pickup day
and changes its accent after sunset:

```yaml
profiles:
  - name: Bins
    calendars:
      - entity: calendar.bins
        label: mdi:delete
        label_icon_color: "{{ 'red' if is_state('binary_sensor.bin_day', 'on') else 'gray' }}"
        color: "{{ '#3f51b5' if is_state('sun.sun', 'below_horizon') else '#03a9f4' }}"
```

In the visual editor, open the calendar and paste the template into the color control's **Custom** field. The control labels it **Template**. The swatch and the calendar's overview row show the resolved colors.

Return a CSS color such as `red`, `#3f51b5`, or `var(--primary-color)`. An empty result, an invalid color, or a keyword such as `home-assistant` or `accent` counts as unset. To follow the calendar color stored in Home Assistant, write `home-assistant` as a fixed `color`, not as the output of a template.

Until a color arrives, the calendar uses its normal fallback: the card's `accent_color` or the icon's surrounding text color. A template in the profile's `color` reaches its chip, its avatar and every [calendar and list under it](/features/todos#putting-a-list-with-a-calendar) that sets no color of its own. A calendar's own `color` reaches that calendar alone, but the first calendar's counts for the whole profile where that has no `color`.

Only a calendar's `color` and `label_icon_color`, the `color` of its [`rules`](/features/filtering#labels-colors-by-words), and a profile's `color` accept color templates. On a card written before profiles, the calendar's accent in `entities` is `accent_color`, which takes them too. Card-wide colors, filters, date ranges, layouts, and actions do not.

## 🔁 How Updates Work

Home Assistant renders the template on its own and pushes a new value to the card whenever something the template depends on changes — there is no polling interval to configure and no need to reload the dashboard.

- **Templates that read entities** update the moment that entity changes state.
- **Templates that use `now()`** are re-evaluated by Home Assistant on a timer, so a title showing the current time keeps itself up to date.

An output change repaints the card without refreshing its calendars or changing which events it shows. A template whose output changes every second repaints the card every second; use one that changes only when the display needs to.

::: info The First Paint
The heading is briefly empty on first paint while Home Assistant renders the template. The card never displays the raw template text.
:::

## ⚠️ When a Template Fails

Errors are reported where you can act on them, and the card itself stays usable:

- **In the visual editor**, a template error from Home Assistant appears under **Title** or the color's **Custom** field.
- **In the browser console**, the error is logged with the template that produced it.
- **On the card**, a rendering error leaves the last result in place. A title that has never rendered successfully stays empty. The card never shows the raw template text.

::: info Literal Braces in a Title
A title cannot show `{{` or `{%` as plain text: any title containing them is rendered as a template.
:::

::: details On Home Assistant Before 2023.9
Error reporting for templates that fail _after_ they were accepted requires Home Assistant 2023.9 or newer. On older versions templating still works, but a template that starts failing later will simply stop updating.
:::

See [Header & Toolbar](/reference/configuration#header-toolbar) and [A Profile's Calendars](/reference/configuration#a-profiles-calendars) in the configuration reference.
