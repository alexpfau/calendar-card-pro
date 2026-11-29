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
