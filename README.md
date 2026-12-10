# Obsical

Month and week calendars for your Obsidian daily notes. Mark each day with emojis
or icons, see your timed tasks and events, and shade holidays.

## Usage

Add a code block to any note:

````markdown
```obsical
view: month
```
````

All parameters are optional and override the plugin settings. Both `key: value`
and `key = value` are accepted.

| Parameter       | Values                                   |
| --------------- | ---------------------------------------- |
| `view`          | `month`, `week`, `year`, `decade`        |
| `date`          | `today`, `2026`, `2026-12`, `2026-12-10` |
| `first-day`     | `monday` ... `sunday`                    |
| `week-numbers`  | `true`, `false`                          |
| `weekends`      | `true`, `false` (highlight them)         |
| `adjacent-days` | `true`, `false`                          |
| `folder`        | Daily notes folder for this block        |
| `events`        | `true`, `false`                          |
| `holidays`      | `true`, `false`                          |

In the calendar:

- The arrows move to the previous or next period.
- The title zooms out: week → month → year → decade.
- A week number opens that week.
- A day number opens its note.
- The chevron next to a day opens the marker checklist. The note is created if
  it does not exist; unchecking markers never deletes a note.

## Daily notes

The default layout is `Daily/YYYY/MM/DD.md`. Both the folder and the path format
(Moment.js tokens) are configurable, as well as an optional template supporting
`{{date}}`, `{{date:FORMAT}}`, `{{time}}` and `{{title}}`.

```yaml
---
calendar-data:
  - 🏃
  - icon:lucide-heart
---
```

## Tasks and events

List items under the configured level 2 headings (`Tasks, Events` by default, or
`Tareas, Eventos` in Spanish) appear in the calendar when they have a start time:

```markdown
## Tasks

- [ ] Dentist [time:: 10:00] [duration:: 45m]
- [x] Call the bank [time:: 9:00]

## Events

- Team dinner [time:: 21:30] [duration:: 2h30]
```

- `time` (or `start`, `hora`, `inicio`) is mandatory, in 24-hour `H:MM` format.
- `duration` (or `dur`, `duración`) is optional: `45`, `45m`, `2h`, `1h30`, `1.5h`
  or `1:30`.
- `(key:: value)` also works, as in Dataview. Checked tasks are struck through.
- Select an item to open the note at that line.

## Recurring tasks and events

Write the rules in `<daily folder>/_recurring.md` (`_recurrentes.md` in Spanish;
configurable). Each rule is a list item with `time` and `repeat`:

```markdown
- Gym [time:: 18:00] [duration:: 1h] [repeat:: weekly mon, thu]
- Standup [time:: 9:15] [repeat:: weekdays]
- Residents meeting [time:: 19:00] [repeat:: monthly 2nd mon]
- Recycling [time:: 20:00] [repeat:: every 2 weeks tue] [from:: 2026-12-01]
```

| `repeat`            | Spanish              | Meaning                           |
| ------------------- | -------------------- | --------------------------------- |
| `daily`             | `diario`             | Every day                         |
| `weekdays`          | `laborables`         | Monday to Friday, except holidays |
| `weekly mon, thu`   | `semanal lun, jue`   | Those days of every week          |
| `every 2 weeks tue` | `cada 2 semanas mar` | Needs `from`                      |
| `monthly 2nd mon`   | `mensual 2º lun`     | Also `last` / `último`            |
| `monthly 15`        | `mensual 15`         | That day of the month             |

Optional fields: `from`, `until` and `except` (dates as `YYYY-MM-DD`).
Occurrences are never written to daily notes.

To skip one occurrence, select it and choose **Skip this day only**, or open the
arrow of that day and uncheck it. Checking it again restores it. Both edit the
`except` field of the rule.

## Holidays and anniversaries

Create one sheet per year, by default `<daily folder>/<year>/_bank_holidays.md`.
The path is configurable; `{year}` is replaced.

```markdown
# Bank holidays 2026

## Holidays

- 01-01: New Year's Day
- 01-06: Epiphany

## Anniversaries

- 1998-03-14 🎂 Birthday of Ann
- 1969-07-20 icon:lucide-moon Moon landing
- 11-02 🔧 Boiler service
```

**Holidays** are the dated list items (`MM-DD` or `YYYY-MM-DD`) outside the
anniversaries section, so the `Holidays` heading is only for your own order. They
are shaded like weekends.

**Anniversaries** are the items under the `Anniversaries` heading (`Efemérides` in
Spanish; configurable): a date, an optional emoji or `icon:<id>`, and a
description.

- Write each one only once, in the sheet of any year: it appears every year.
  If you copy a sheet, repeated entries are shown once; to delete one, remove it
  from every sheet that has it.
- With a year (`1998-03-14`) it starts that year and shows the years elapsed.
- 29 February is shown on the 28th in common years.
- The `anniversaries: false` block parameter hides them.

## Markers

Configure them in the settings. A marker is an emoji or `icon:<id>`, where `<id>`
is any icon registered in Obsidian: the bundled Lucide set and the custom icons
added by the Iconify plugin. Plugins that do not register their icons in Obsidian
are not listed.

Removing or changing a marker in the settings does not rewrite existing notes.
Old values are still shown and can be unchecked from the day's checklist.

## Theming

The calendar uses Obsidian CSS variables, so themes apply; the time capsules use
their own electric blue. Shading, grid lines, capsule color and day height can be
changed with the Style Settings plugin.

## Installation

Copy `main.js`, `manifest.json` and `styles.css` to
`<vault>/.obsidian/plugins/obsical/` and enable the plugin.

## Development

```sh
npm ci
npm run build
npm run lint
npm test
```

To release, run `npm version patch` and push the tag.

The settings screen uses the classic `display()` API to support Obsidian 1.8.7,
so its options do not appear in the settings search of Obsidian 1.13 and later.
