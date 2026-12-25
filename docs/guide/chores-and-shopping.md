# Chores & Shopping

A card of to-do lists alone, with no calendar, for the kitchen tablet and the same card on a phone at the store. It answers one question: what do we still need to do or buy? Anna, Ben and Leo are the invented family of [the Family Hub](/guide/family-calendar), and the lists work for any household.

## 🖼️ See It

<img src="https://raw.githubusercontent.com/alexpfau/calendar-card-pro/main/.github/img/story_chores_shopping.png" alt="The card on a kitchen tablet and a phone: on the tablet a rail of Today, Scheduled, All and Completed beside every list as a card of its next to-dos, the shopping list first with milk, bread and eggs, then the household's chores with an overdue oven clean; on the phone the shopping list on its own page, Add item at its top, a note under the cake and one under Bread"><br>

The kitchen tablet on All, every list at a glance, and a phone on the shopping list at the store.

## 📋 Copy the Card

Replace each `todo.*` with a to-do list of your own. Both lists here are Local To-do lists, which keep notes and due dates; Home Assistant's Shopping List works too, but keeps titles alone. See [What Each List Can Do](/features/todos#what-each-list-can-do).

```yaml
type: custom:calendar-card-pro
title: Chores & Shopping
toolbar:
  show: true
config_version: 7
profiles:
  - id: shopping
    color: '#26a69a'
    avatar: mdi:cart
    todo_lists:
      - entity: todo.shopping
        name: Shopping
        label: mdi:cart
        show_avatar: false
  - id: household
    color: '#8d6e63'
    avatar: mdi:home
    todo_lists:
      - entity: todo.household
        name: Household
        label: mdi:home
        show_avatar: false
```

::: tip Build It in the Editor
Quick Setup builds a card on calendars, so it does not offer this one. In the visual editor, make a profile for each list with **Add** under **Profiles**, then remove the card's calendars. A profile's page sets its color and avatar, and its list's page the list's name and label. See [Adding a Profile](/features/people#adding-a-profile).
:::

## 🧭 What It Adds

| Editor                  | YAML                                               | What it adds                                                                                                                     |
| ----------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Profiles                | profiles holding `todo_lists` alone                | A card of the lists alone: it is its To-dos view                                                                                 |
| Profiles › each list    | a list's `name` and `label`, its profile's `color` | Each list named, with a cart or a house in its color, so the two never read as one                                               |
| Card & Header › Toolbar | `show: true`                                       | Add, refresh and search in a row of their own, a filter that hides a list on one device, and on a tablet the button for the rail |

A card with lists and no calendars is the [To-dos view](/features/todos#the-to-dos-view) on its own, so it has no days and no layouts to switch between. See [A Card of To-do Lists Alone](/features/todos#a-card-of-to-do-lists-alone).

- **On the kitchen tablet**, a rail beside the to-dos holds **Today**, **Scheduled** and **All**, each with its count, then **Completed**, and every list under **My Lists**; the first button on the toolbar shows or hides it. On a phone, or a card too small for the rail, it is a menu under the title.
- **All** shows every list as a card of its next to-dos, the shopping first. The card opens there the first time, and after that where it was left, on each device.
- **A list's page** ends with an **Add to-do** line, so a new item goes on in one line: **Return** adds it and keeps the line open for the next one. See [Adding From a List](/features/todos#adding-from-a-list).
- **Today** splits the household's chores into the parts of the day, each but Overdue with its own **Add to-do**. Undated items, such as most shopping, are on All and their list's page instead. See [Today in Sections](/features/todos#today-in-sections).
- **Notes** show under a to-do's title on Today, Scheduled, Completed and a list's page, so _Whole grain, sliced_ under Bread is read at the shelf without opening it. All shows their first two lines, each cut to one line, to keep each list's card short.
- **Checking off** takes a press on the circle, with 3 seconds to take it back, and the item moves to **Completed**, grouped by the day it was done where the list records that. A to-do dragged onto another list moves there. See [Checking Off & Editing](/features/todos#checking-off-editing) and [Drag & Drop](/features/todos#drag-drop).

## 🔀 Adapt It

- **A list each.** Add a profile for each person, with their face and color and their list, and the card holds everyone's chores beside the household's:

  ```yaml
  profiles:
    # shopping and household as above
    - id: anna
      color: '#ff6c92'
      person: person.anna
      todo_lists:
        - todo.anna
    - id: ben
      color: '#03a9f4'
      person: person.ben
      todo_lists:
        - todo.ben
  ```

  Four lists make All longer, so on a phone open a list from the menu under the title rather than scrolling.

- **A locked wall tablet.** `allow_edit: false` and `allow_delete: false` under `todos:` keep items from being renamed or deleted by accident, while checking off and adding still work. See [Locking a Wall Tablet](/features/todos#locking-a-wall-tablet).
- **A shopping card.** Keep `todo.shopping` alone for a card that holds the shopping list and nothing else, such as on a phone dashboard.

## 📚 Next Steps

- [To-dos](/features/todos) — every to-do option, and what each surface does
- [The To-dos View](/features/todos#the-to-dos-view) — the rail, All, Today and each list's page
- [What Each List Can Do](/features/todos#what-each-list-can-do) — what each integration keeps: dates, times, notes
- [Family Hub](/guide/family-calendar) — the same family's week, with these lists on its days
- [Configuration Reference](/reference/configuration#to-dos) — every option
