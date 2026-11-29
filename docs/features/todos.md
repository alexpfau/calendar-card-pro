# To-dos

Calendar Card Pro shows Home Assistant's to-do lists beside the calendars. Name the lists under
`todo_lists`, and a card can hold both: what is planned and what needs doing.

## ☑️ Adding To-do Lists

`todo_lists` names the lists, in the order the card shows them: a `todo.*` entity ID, or an
entry with options of its own, such as a name or a color.

```yaml
type: custom:calendar-card-pro
entities:
  - calendar.family
todo_lists:
  - todo.chores
  - entity: todo.groceries
    name: Groceries
    show_in_calendar: false
```

- An entry that names no `todo.*` entity is left out, with a warning in the browser's console.
- `show_in_calendar: false` keeps a list's dated to-dos off calendar days, for a list such as
  groceries that has no dates worth showing there.

## 📋 The To-dos View

The To-dos view takes the calendar's place in the card, for working through the lists. Press
**To-dos** in the view switcher, or the To-dos button where the toolbar draws no switcher, and
press a layout to go back. `view: todos` starts the card there.

```yaml
type: custom:calendar-card-pro
entities:
  - calendar.family
todo_lists:
  - todo.chores
  - todo.groceries
view: todos
```

- **Today** shows what is overdue and what is due today, **Scheduled** every dated to-do by day,
  **All** each list as a card of its next to-dos, and **Completed** what was checked off, by list.
  A list under **My Lists** opens on its own, with a field at the top to add to it.
- Today and Scheduled appear once a list can keep due dates, or holds a to-do that has one.
- On a card at least 720 px wide, and tall enough, the destinations sit in a rail beside the to-dos, and the
  toolbar's sidebar button shows or hides it. Narrower, they move into a menu under the title.
- The first time, the view opens on All. After that it opens where you last chose, on this device.
- The card keeps its height when it switches, so nothing below it moves.

## ✅ Checking Off & Editing

Press a to-do's circle to check it off, and press it again within 3 seconds to take that back:
only then is it sent to Home Assistant. A checked to-do stays where it is until the list has been
left alone for 5 seconds, then moves to Completed. Press a to-do's title for its details, to
rename it, give it notes or a due date, or delete it.

```yaml
todos:
  allow_edit: false
  allow_delete: false
```

- `allow_edit: false` keeps to-dos from being renamed, dated or noted, and `allow_delete: false`
  keeps them from being deleted and a list's completed to-dos from being removed. Checking off and
  adding stay available.
- What a to-do offers also depends on its list: a list that keeps no due dates offers none, and a
  list that only takes new items says **Add only**.
- A check-off still waiting when the card goes away, such as on a switch of dashboard view, is sent
  at once.

::: details When a Change Does Not Save
**Not saved** says why Home Assistant refused a change, and **Not confirmed yet** means it took the
change but the list has not shown it since. Neither is retried. While the keyboard stays on a
checked circle, it can be taken back for up to 30 seconds. Writing to a list needs Home Assistant
2024.1 or later; before that, every list is read only.
:::

## 🛒 A Card of To-do Lists Alone

A card with lists and no `entities` shows its lists alone, such as a shopping card.

```yaml
type: custom:calendar-card-pro
title: Shopping
todo_lists:
  - entity: todo.groceries
    name: Groceries
```

**→ [To-dos in the configuration reference](/reference/configuration#to-dos)** — every to-do option.
