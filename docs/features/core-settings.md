# Calendars

A card shows the calendars listed under its [profiles](/features/people), and each can have a name, a color, a label and
more of its own. Which of its events show is on [Filtering & Text Replacement](/features/filtering).

## 🗂️ Entity Configuration

A calendar is its entity ID, or an entry with options:

```yaml
profiles:
  - name: Family
    calendars:
      - calendar.family
      - entity: calendar.work
        color: '#ff6347' # its bar, its tint
        event_color: '#1e90ff' # its events' titles
```

What a profile has counts for all its calendars: its color, its [avatar](/features/people#name-color-avatar), its
[lane](/features/lanes) and [who sees it](/features/people#who-sees-a-profile).

### Available Options for Entity Configuration Objects

All of them are in the [reference](/reference/configuration#a-profiles-calendars). One you leave out follows the card. Those
that need more than a line are below.

### Naming a Calendar in the Card

`name` is what the card calls a calendar, in place of Home Assistant's name:

```yaml
profiles:
  - calendars:
      - entity: calendar.anna_personal
        name: Anna
```

It stands in the filter, in an event's details and where a calendar couldn't be loaded, and names a profile that has neither a `name` nor a `person`, if it is the first calendar there. On the events themselves a [label](#choosing-how-a-label-is-read) says whose they are.

### Showing a Calendar Under Conditions

`visibility` on a profile shows it only where Home Assistant's conditions hold: to one person, on a large screen, or while
nobody is on vacation.

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_visibility_two_people_v7.2.png" alt="One Family card as two people see it. Signed in as Anna, it shows her working from home now, Leo's afternoon at Grandma's and the family dinner. Signed in as Ben, it shows his business trip on Day 3 of 3, his work under way, Leo's afternoon at Grandma's, his train home and the family dinner" width="450"><br>

```yaml
type: custom:calendar-card-pro
config_version: 8
profiles:
  - name: Family
    calendars:
      - calendar.family
  - name: Anna Work
    visibility:
      - condition: user
        users:
          - 8a1c3f2e9b0d4c6a
      - condition: state
        entity: input_boolean.vacation
        state: 'off'
    calendars:
      - calendar.anna_work
```

All conditions must hold. They are those of a card's **Visibility** tab, and in the visual editor **Who Sees It** on a
profile's page has Home Assistant's own editor for them, which picks people by name. What is hidden is gone from search, the
filter and adding too.

::: warning Not a Privacy Control
Anybody with a login can still read the calendar in Home Assistant, and the card's YAML too.
:::

::: details Which Conditions Need a Newer Home Assistant
`user`, `state`, `numeric_state`, `screen`, `time`, `location`, `and`, `or` and `not` always work. `template`, `sun`, `zone`,
`device`, and a `state` that must have held `for` a while, need Home Assistant 2026.10. Where they don't work, the profile stays hidden. With `for`, a `state` names its entity with
`entity_id` in place of `entity`.
:::

### Keeping a Calendar Private

`private: true` hides the titles of a calendar's events: the card shows only that somebody is busy, and nothing about why. Titles read "Private" behind a lock, and place and description don't show:

```yaml
profiles:
  - name: Ben
    calendars:
      - calendar.ben
      - entity: calendar.ben_work
        private: true
```

- **Everywhere on the card:** in search and at full size too. An event's details say "Private" in place of what it has, and
  nobody can change it there.
- **For everybody,** you too. To keep your own titles, see [below](#private-for-everyone-but-you).
- **Another word:** [`replace_with: Busy`](/features/filtering#hiding-what-an-event-is-about) beside it takes the place of "Private". With a `replace_pattern`, it does nothing.

In the visual editor it is **Private**, on the calendar's page. No copying or pasting of settings ever changes it.

#### Private for Everyone but You

Put the calendar in two profiles, and choose [who sees each](/features/people#who-sees-a-profile): one for you as it is, and
one for the others with `private`. Both can have the same name, since everybody sees only one of them. In the visual editor,
**Who Sees It** lets you pick the people by name, so start there.

```yaml
profiles:
  - name: Ben
    visibility:
      - condition: user
        users:
          - 8a1c3f2e9b0d4c6a # you
    calendars:
      - calendar.ben_work
  - name: Ben
    visibility:
      - condition: user
        users:
          - 1f7b0c5d2e8a4936 # everybody else
          - 6d3e9a1b7c2f4058
    calendars:
      - entity: calendar.ben_work
        private: true
```

For YAML by hand, a person's long ID is in Home Assistant under **Settings → People → Users**: open the user, and copy the
**ID**.

::: warning Only `private` Hides What an Event Says
`show_location: false` and `show_description: false`, **Never Show** in the visual editor, leave a line off the card, and a
press on the event still shows it. And `private` hides it on this card alone:

- **Home Assistant still shows it** to everybody who can open the calendar there. An
  [`event_tap_action`](/features/actions#tapping-an-event) of `more-info` leads right to it.
- **The browser keeps it.** The card stores the events it loaded, their words included, in the browser of every device that
  shows it. For a secret, don't put the calendar on a shared screen at all.
- **A second entry of the calendar** without `private` shows its events as they are, and one that takes only some words, such
  as "Doctor", says by itself what they are about.
  :::

### Using the Colors From Home Assistant

Home Assistant has a color for each calendar. Follow it for the whole card, or for one calendar or profile with `color`:

```yaml
accent_color: home-assistant
profiles:
  - calendars:
      - calendar.work
      - entity: calendar.family
        color: '#43a047' # its own wins
```

It needs Home Assistant 2026.2. Only Google Calendar brings colors along, and only for calendars added since then. For any
other, choose one in **Settings → Devices & Services → Entities**, in the calendar's settings. Without one, the card's own
color is used.

### Choosing How a Label Is Read

A label stands before the title of each of a calendar's events, after the avatar. The card sees by the value what it is:

```yaml
profiles:
  - calendars:
      - entity: calendar.family
        label: 📅 # text or an emoji
      - entity: calendar.work
        label: mdi:briefcase # an icon
      - entity: calendar.school
        label: /local/school.png # a picture
```

| Option                         | Type           | Default             | Description                                                                                                                                        |
| ------------------------------ | -------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `calendars → label`            | string or list | -                   | Text, an emoji, `mdi:` and an icon, a picture's address, `person.` and a person, `home-assistant`, or [several](#combining-a-picture-an-icon-text) |
| `calendars → label_type`       | string         | seen from the value | `none`, `text`, `icon`, `image`, or `tag` for a word in a small gray tag                                                                           |
| `calendars → label_icon_color` | string         | -                   | Color of an icon, except in an all-day pill                                                                                                        |
| `calendars → label_image_size` | string         | as tall as the text | [Height of a picture](#sizing-a-picture-label)                                                                                                     |

Write `label_type: text` where the card takes your words for something else, such as `/dev`. To hide all labels in a layout, see
[Hiding Calendar Labels](/features/event-content#hiding-calendar-labels).

### Showing a Person's Picture

For everything of hers, give the [profile](/features/people#name-color-avatar) `person: person.anna`. For one calendar alone,
`label: person.anna`. Without a picture in Home Assistant, a label shows nothing.

### Using a Picture Home Assistant Already Serves

An address beginning with `/api/` works too, such as an entity's `entity_picture`, but not one with a `token=` in it, which
soon runs out.

### Following the Icon From Home Assistant

`label: home-assistant` shows the icon the calendar has in Home Assistant. If it has none, there is no label. Choose one where
you choose its color.

### Combining a Picture, an Icon & Text

A list draws one after the other:

```yaml
profiles:
  - name: Anna
    avatar: none
    calendars:
      - entity: calendar.anna
        label: person.anna
        label_image_size: 2em
        rules:
          - words: Office|WFH
            label: [person.anna, mdi:briefcase]
```

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/example_label_parts.png" alt="Three days of Anna's events, each led by her face drawn at twice the text's height: her Office and WFH rows also carry a briefcase icon after the face, while Baby gym, Book club, Call Ben, Coffee with Jana and Pilates show the face alone" width="450"><br>

`{tag: Work}` in a list is a gray tag. The rule gives some events [a label of their own](/features/filtering#labels-colors-by-words).

### Sizing a Picture Label

`label_image_size: 2em` makes a picture twice as tall as the text. It takes a length such as `2em` or `40px`, not a
percentage, and counts where a title has a line of its own, so not in a wide Month's days, in Grid's all-day rows or in an all-day pill.

### Scaling One Calendar's Text

`text_scale` makes one calendar's events smaller or larger, so a school calendar takes less room:

```yaml
profiles:
  - calendars:
      - calendar.family
      - entity: calendar.school
        text_scale: 0.75
```

`0.75` is three quarters of the usual size, and `1.25` a quarter more. It counts in every layout but Year, for titles, times, places and icons alike.

**→ [A Profile's Calendars in the configuration reference](/reference/configuration#a-profiles-calendars)** — every option a
calendar takes.
