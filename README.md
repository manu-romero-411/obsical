# Obsical

Calendar views for your Obsidian daily notes: month, week, year and decade, with
emoji or icon markers, timed tasks and events, recurring items, holidays and
anniversaries. Everything is stored in plain Markdown inside your vault.

The interface is available in English and Spanish, following the app language.

## Contents

- [Installation](#installation)
- [Quick start](#quick-start)
- [The calendar](#the-calendar)
- [Files](#files)
- [Markers](#markers)
- [Tasks and events](#tasks-and-events)
- [Recurring items](#recurring-items)
- [Holidays and anniversaries](#holidays-and-anniversaries)
- [Rules for days off](#rules-for-days-off)
- [Settings](#settings)
- [Theming](#theming)
- [Development](#development)

## Installation

Obsidian 1.8.7 or later is required. Download `obsical-<version>.zip` from the
[releases](https://github.com/manu-romero-411/obsical/releases), unzip it in
`<vault>/.obsidian/plugins/`, reload Obsidian and enable **Obsical** under
**Settings → Community plugins**.

The `continuous` pre-release holds the build of the latest commit.

## Quick start

1. In the plugin settings, set your **Daily notes folder** and **Path format**.
2. Add this block to any note:

````markdown
```obsical

```
````

## The calendar

- The arrows move to the previous or next period.
- The title zooms out: week → month → year → decade.
- A week number opens that week.
- A day number opens its note, creating it if needed.
- The arrow next to a day opens its checklist of markers and recurring items.
- The heart calendar button opens the holiday sheet of the year on screen, and the
  globe button the global one. A missing sheet is created with its headings.

The year view shows the twelve months in small. A dot marks the days with
markers, timed items or anniversaries (recurring items only if enabled in the
settings), and holidays are shaded. Selecting a day opens its note, and selecting
a month name opens that month. Right-click a day (long press on Android) to tick
its markers without opening it. Hover a day to read what it holds.

Weekends are shaded in grey, days off in orange and holidays in red. A holiday
stays red on a weekend or on a day off. A day is a day off when it has a marker
named `vacation`, `holiday`, `PTO`, `day off`, `time off`, `annual leave`,
`vacaciones`, `vacas`, `día libre`, `asuntos propios` or similar, ignoring case
and accents.

Markers are shown next to the day number and wrap as needed. In narrow panes the week turns
into a vertical list, and the month view only shows start times and the emojis of
anniversaries.

### Block parameters

All of them are optional and override the settings. Both `key: value` and
`key = value` are accepted, and lines starting with `#` are comments.

````markdown
```obsical
view: week
week-numbers: true
```
````

| Parameter       | Values                                   |
| --------------- | ---------------------------------------- |
| `view`          | `month`, `week`, `year`, `decade`        |
| `date`          | `today`, `2026`, `2026-12`, `2026-12-10` |
| `folder`        | Daily notes folder for this block        |
| `first-day`     | `monday` ... `sunday`                    |
| `week-numbers`  | `true`, `false`                          |
| `weekends`      | `true`, `false` (shade them)             |
| `adjacent-days` | `true`, `false`                          |
| `events`        | `true`, `false` (including recurring)    |
| `holidays`      | `true`, `false` (shade them)             |
| `anniversaries` | `true`, `false`                          |

## Files

With the default settings in English:

```text
Daily/
├── _global_holidays.md      Holidays and anniversaries of every year
├── _recurring.md            Rules of the recurring items
└── 2026/
    ├── 2026.md              Rules for the days off of 2026
    ├── _bank_holidays.md    Holidays of 2026, anniversaries from 2026 on
    └── 12/
        └── 10.md            A daily note
```

All of them are optional. In Spanish, the default names are
`_festivos_globales.md` and `_recurrentes.md`. Names and paths are configurable.

The path of daily notes uses Moment.js tokens (`YYYY/MM/DD` by default). A
template can be set for new notes; it supports `{{date}}`, `{{date:FORMAT}}`,
`{{time}}` and `{{title}}`.

## Markers

Define them in the settings as an emoji or an icon, plus a label. The icon picker
searches:

- The icon packs of the vault: zip files and folders of SVG files in
  `.obsidian/icons`, where Iconize and similar plugins keep them. Another folder
  can be set.
- The bundled Lucide set.
- Icons that other plugins register in Obsidian, such as Iconify.

The shortcodes of Iconize can be typed too, such as `:FasStar:` (the prefix of
the pack followed by the icon name), as a marker or as the mark of an
anniversary. They are looked up in the same folder.

A chosen or typed pack icon is copied into the settings of Obsical, so it keeps working
without the pack or the plugin that downloaded it, also on synced devices.

Toggle them from the arrow of a day. They are stored in the `calendar-data`
property of that day's note, which is created if it does not exist:

```yaml
---
calendar-data:
    - 🏃
    - icon:lucide-heart
---
```

Removing or changing a marker in the settings does not rewrite existing notes.
Old values are still shown and can be unchecked on each day.

## Tasks and events

List items of a daily note, under the configured level 2 headings, appear in the
calendar when they have a start time:

```markdown
## Tasks

- [ ] Dentist [time:: 10:00] [duration:: 45m]
- [x] Call the bank [time:: 9:00]

## Events

- Team dinner [time:: 21:30] [duration:: 2h30]
```

- `time` (or `start`, `hora`, `inicio`) is mandatory, in 24-hour `H:MM` format.
- `duration` (or `dur`, `duración`) is optional: `45`, `45m`, `2h`, `1h30`,
  `1.5h` or `1:30`.
- `(key:: value)` also works, as in Dataview. Checked tasks are struck through.
- Select an item to open the note at that line.

## Recurring items

Write the rules in the recurring file, as list items with `time` and `repeat`:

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

Optional fields: `from`, `until` and `except` (dates as `YYYY-MM-DD`, comma
separated). Occurrences are never written to daily notes. Rules that cannot be
understood are listed above the calendar.

**Skipping one day:** select the occurrence and choose **Skip this day only**, or
open the arrow of that day and uncheck it. Checking it again restores it. Both
edit the `except` field of the rule.

Changing a rule also changes past days. To keep the history, add `until` to the
old rule and write a new one with `from`.

## Holidays and anniversaries

Both are written in sheets with the same format. Anniversaries can also be
written in any daily note.

| Where                              | Holidays   | Anniversaries                  |
| ---------------------------------- | ---------- | ------------------------------ |
| Global: `_global_holidays.md`      | Every year | Every year                     |
| Yearly: `<year>/_bank_holidays.md` | That year  | That year and all the next     |
| Daily note: `<year>/<month>/<day>` | -          | That day, every following year |

Use the global sheet for whatever never changes or happened before the vault, the
yearly one for movable holidays, and the daily note for whatever happens that
day. The level 1 title is free; the level 2 headings separate the parts and their
names are configurable.

Global sheet:

```markdown
# Every year

## Holidays

- 01-01 New Year's Day
- 1978-12-06 Constitution Day

## Anniversaries

- 1998-03-14 🎂 Birthday of Ann
- 1969-07-20 icon:lucide-moon Moon landing
- 11-02 🔧 Boiler service
```

Yearly sheet:

```markdown
# Bank holidays 2026

## Holidays

- 04-03 Good Friday

## Anniversaries

- 06-19 🎓 Graduation ceremony
```

- Each item is `MM-DD` or `YYYY-MM-DD`, followed by a description. Anniversaries
  may put an emoji or `icon:<id>` before the description.
- The year is the one in which it happened: the item is not shown before it, and
  the elapsed years are displayed.
- An anniversary of a yearly sheet without a year counts from the year of that
  sheet. In the global sheet, no year means no count.
- In the holidays of a yearly sheet, items dated in another year are ignored.
- Holidays are shaded in red. Their name is shown in the week view and in
  the tooltip of the day number.
- An anniversary on 29 February is shown on the 28th in common years.
- Items before the first level 2 heading count as holidays. Items under any other
  level 2 heading are ignored; use level 3 headings to group them.
- The same description on the same day in several places is shown once, so
  copying a sheet to the next year does not duplicate anything. A written year
  wins; otherwise the oldest one counts.

### In a daily note

Write them under the anniversaries heading. No date is needed, as the note gives
it:

```markdown
## Anniversaries

- 🎓 Graduation
- 🏠 The house was built [year:: 1998]
```

It is shown on that day and on the same day of every later year, with the elapsed
years. `[year:: 1998]` (or `[año:: 1998]`) counts from an earlier year, although
nothing is shown before the date of the note. Indented items are taken as details
and ignored.

## Rules for days off

Rules describe how many days off you have and when you may take them. A broken
rule is shown in red above the calendar. Nothing is ever blocked.

### Where to write them

In the note of the year, `<year>/<year>.md` inside the daily notes folder, which
also works as the folder note of that year. They apply to the year of the note,
under the level 2 heading `Rules`. Both the path and the heading are settings.

```markdown
# 2026

## Rules

### 🌴 Vacation

- days-per-year: 27
- months-threshold: 13
- months-07..08: >=15
- month-12: <=5
- each-month: <=10
```

### Syntax

One rule per list item, written as `key: value`. Keys and values contain no
spaces; the only space goes after the colon, and it is optional. Both are in
lower case in any language (capital letters are accepted).

**A rule that is not written does not exist.** There are no hidden limits: a note
with only `month-12: <=5` limits December and nothing else.

| Key                | Value              | Meaning                                       | If missing            |
| ------------------ | ------------------ | --------------------------------------------- | --------------------- |
| `days-per-year`    | number             | Days off earned in the year                   | No limit on the total |
| `months-threshold` | `1` to `36`        | Months, from 1 January, to take those days    | No deadline           |
| `month-MM`         | condition          | Limit for one month                           | No limit              |
| `months-MM..MM`    | condition          | Limit for a range of months, taken as a whole | No limit              |
| `each-month`       | condition          | Limit for every month, one at a time          | No limit              |
| `counted-days`     | `working` or `all` | Which marked days are subtracted and counted  | `working`             |

`counted-days` is not a limit but a way of counting. With `working`, weekends and
holidays of the [sheets](#holidays-and-anniversaries) are not counted, even if
marked. With `all`, every marked day is.

#### Months

- `MM` is the month number: `07` or `7` is July.
- A range includes both ends: `07..08` is July and August together.
- Numbers above 12 belong to the following year: `13` is the next January.
- A range that goes backwards crosses the year: `12..01` is the same as `12..13`.
- `each-month` covers the months of `months-threshold`, or twelve without it.

#### Conditions

| Condition  | Meaning                    |
| ---------- | -------------------------- |
| `>=5`      | At least 5 days            |
| `<=10`     | At most 10 days            |
| `>=5,<=10` | Both, separated by a comma |

For an exact number, write both: `>=15,<=15`.

### Which markers they apply to

The level 3 heading says it. Use one heading for each separate balance.

| Heading                       | Applies to                                 |
| ----------------------------- | ------------------------------------------ |
| `### 🌴` or `### 🌴 Vacation` | Days marked 🌴                             |
| `### 🌴🏖️ Summer`             | Days marked with either, as one balance    |
| `### Personal days`           | The marker with that name, if there is one |
| none, or any other text       | Every [marker for days off](#the-calendar) |

Markers can also be `icon:<id>` or Iconize shortcodes. The text after them is the
name shown in the warnings.

### How days are counted

- A day counts when its daily note has the marker, whether past or planned.
- `days-per-year` is a balance. Days left over from an earlier year are spent
  first: until its `months-threshold` ends, or for good without one.
- `month-MM`, `months-MM..MM` and `each-month` look at the calendar: they count
  the marked days of those months, whichever year's balance pays for them.
- Rules of one year are not copied to the next one: write them in each note.

### Warnings

| Warning        | When                                                           |
| -------------- | -------------------------------------------------------------- |
| Too many days  | The balance of `days-per-year` is exceeded                     |
| Days not taken | `months-threshold` is over and days are left                   |
| Maximum        | A `<=` condition is exceeded                                   |
| Minimum        | A `>=` period is over, or the days left can no longer reach it |

Lines that are not understood are listed above the calendar.

### Examples

Spain, where days can be taken until January of the next year:

```markdown
## Rules

- days-per-year: 22
- months-threshold: 13
```

A company that closes in August and limits December:

```markdown
## Rules

- days-per-year: 27
- month-08: >=15
- month-12: <=5
```

Two separate balances, one of them in calendar days:

```markdown
## Rules

### 🌴 Vacation

- days-per-year: 30
- counted-days: all
- months-threshold: 12

### 🏠 Personal days

- days-per-year: 6
- each-month: <=2
```

## Settings

| Setting             | Default                   | Notes                             |
| ------------------- | ------------------------- | --------------------------------- |
| Daily notes folder  | `Daily`                   | Empty for the vault root          |
| Path format         | `YYYY/MM/DD`              | Moment.js tokens                  |
| Template file       | none                      | For new daily notes               |
| Confirm creation    | on                        | When selecting a day number       |
| Default view        | month                     | Month, week or year               |
| First day of week   | Monday                    |                                   |
| Highlight weekends  | on                        |                                   |
| Recurring dots      | off                       | Year view                         |
| Adjacent months     | on                        | Days shown in the month view      |
| Week numbers        | off                       | ISO 8601 or "1 January is week 1" |
| Tasks and events    | on                        |                                   |
| Section names       | `Tasks, Events`           | Comma separated                   |
| Items per day       | 3                         | Month view                        |
| Recurring file      | `_recurring`              |                                   |
| Shade holidays      | on                        | `weekdays` rules skip them anyway |
| Yearly sheet        | `{year}/_bank_holidays`   | `{year}` is replaced              |
| Global sheet        | `_global_holidays`        |                                   |
| Holidays heading    | `Holidays, Bank holidays` | `Festivos` in Spanish             |
| Anniversaries       | on                        |                                   |
| Anniversary heading | `Anniversaries`           | `Efemérides` in Spanish           |
| Note of the year    | `{year}/{year}`           | Rules for days off                |
| Rules heading       | `Rules`                   | `Reglas` in Spanish               |
| Markers             | five emojis               | Value and label                   |
| Icon packs folder   | `.obsidian/icons`         | For the icon picker               |

## Theming

The calendar uses Obsidian CSS variables, so themes apply; the time capsules use
their own electric blue. With the Style Settings plugin you can change the shading
of weekends, holidays and days off, the grid lines, the capsule color and the day
height.

## Development

```sh
npm ci
npm run dev     # rebuild on change
npm run build   # type check and production build
npm run lint
npm test
```

Sources are organized in `src/utils` (parsers and date logic, without Obsidian
imports), `src/data` (vault access) and `src/ui` (views and settings).

Every push to `main` publishes the `continuous` pre-release. To publish a release,
run `npm version patch` (or `minor`, `major`) and `git push --follow-tags`: the
tag must match the version in `manifest.json`.

The settings screen uses the classic `display()` API to support Obsidian 1.8.7,
so its options do not appear in the settings search of Obsidian 1.13 and later.
