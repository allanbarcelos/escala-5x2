# Escala 5x2 — work schedule planner for the end of the 6x1 week

[Português](README.md) | **English**

Single-page React (Vite + Tailwind CSS) app that helps a Brazilian business owner organise their team's schedule under Constitutional Amendment 141/2026, which ended the 6x1 week: up to 42 hours and two weekly rest days from 16/12/2026, and 40 hours from 16/12/2027. The owner picks the business sector and activity, sets opening hours and how many people each role needs at the same time, registers the employees (on screen or in an Excel spreadsheet) and gets a legal schedule with the least overtime possible, plus how many hires would remove the rest. The UI is in Brazilian Portuguese because that is the target audience.

**Site:** https://allanbarcelos.github.io/escala-5x2/

## Privacy

Employee data never leaves the browser:

- the form is kept only in the browser's `localStorage`, under the key `escala-5x2:v1`;
- there is no server, database, login, cookie or analytics;
- spreadsheets are created and read in the browser (ExcelJS, loaded only when used); nothing is uploaded;
- "Apagar todos os dados" removes the key.

The site says so in the hero, at the top of the employee step, in the live summary and in the spreadsheet panel.

## Run

```
npm install
npm run dev          # http://localhost:5173
npm test             # engine, legal checks, spreadsheet and render tests
npm run test:coverage  # the same, with coverage (coverage/ folder)
npm run lint         # oxlint
npm run db:validate  # checks the JSON database
npm run build        # validates the database, runs the tests, then builds dist/
```

Node 22 (`.nvmrc`). Behind a corporate proxy, set `NODE_OPTIONS=--use-system-ca` before `npm install`.

Preview the rules in force on another date with `?data=YYYY-MM-DD`:

- `?data=2026-12-10`: before the amendment (44 hours, one weekly rest day, 6x1 allowed);
- `?data=2027-03-01`: first stage (42 hours, two rest days, up to 8h24 a day);
- `?data=2027-12-16`: second stage (40 hours, 8 hours a day).

Without it, the site uses today's date in Brazil (America/Sao_Paulo). A date the database does not cover falls back to today.

## What the user does

1. **Ramo:** picks one of 10 sectors and 33 activities (commerce, food service, health, industry, services, security and cleaning, hotels, transport, farming, domestic employers). The activity brings typical opening hours, roles and minimum staff, the Sunday rule and the schedule types it may use (5x2, 12x36, 6-hour rotating shifts).
2. **Funcionamento:** adjusts opening days and hours (past midnight and 24-hour operation included), how many people each role needs at the same time and, optionally, time bands with another number (e.g. 3 waiters from 11:30 to 14:30, 1 doorman from 19:00 to 07:00). Also whether the business opens on public holidays (the national ones of the next 12 months are listed; local ones can be added), the schedule start date and whether a collective agreement covers working hours. Empty hours, bands without length and roles with no name or a repeated name block the next step with the message next to the field.
3. **Funcionários:** registers people one by one or in bulk, or downloads the spreadsheet template, fills it and imports it. Per person: name, role, weekly hours, salary (optional; blank means the minimum wage), preferred shift, fixed day off, days they cannot work, sex (women get every other Sunday off), under 18 (no night work, no overtime) and absent (vacation or leave: left out of the schedule).
4. **Escala:** gets the schedule for a full cycle of weeks with dates, staggered breaks, staff present against staff needed, monthly overtime, night hours, compliance warnings and the cost on top of salaries (overtime with its paid-rest reflex, night premium, holidays paid double, the indemnified 12x36 break). Per role, the **overtime or hire?** comparison shows how many hires are unavoidable to keep the opening hours, how many remove all avoidable overtime, and which option costs the business least per month, with adjustable employer charges, benefits, admission cost and indirect cost of overtime (defaults: 70%, R$ 0, R$ 0 and 20%) and the formula on screen. Without a salary, the minimum wage is used and the page says so (2027's is shown as announced, not yet decreed).
5. **Edits and tools:** swap a work day for a day off (or back) by clicking the grid, with the legal check redone at once; see the month calendar with holidays; produce each person's own schedule (WhatsApp text, `.ics` calendar, print); save scenarios, compare them side by side and make a full JSON backup. The schedule can be printed (every week, landscape) or downloaded as an Excel spreadsheet.

## Excel spreadsheets

`SpreadsheetService` turns the form and the schedule into plain spreadsheet models and reads a filled spreadsheet back into the form. `lib/xlsx.js` is the only module that knows the file format: it writes and reads `.xlsx` with ExcelJS, imported dynamically so the 900 kB library is downloaded only when someone imports or exports.

**Template / registration** (`escala-5x2-modelo.xlsx`, `escala-5x2-cadastro.xlsx`):

| Sheet | Content |
|---|---|
| `Instruções` | how to fill it in |
| `Funcionários` | one row per person: name, role (dropdown from `Funções`), weekly hours, monthly salary, preferred shift (dropdown), fixed day off (dropdown), one Sim/Não column per day they cannot work (dropdown), sex, under 18 and absent |
| `Funções` | role and how many people at the same time |
| `Faixas` | optional: role, from, to and how many people in that part of the day |
| `Funcionamento` | day, open (Sim/Não), opening and closing time (HH:MM) |
| `Feriados` | optional: local holidays (date and name) |
| `Empresa` | sector, activity, schedule type, collective agreement, holiday opening and start date, so an exported registration restores them |

The template already carries the roles and hours of the current form. Columns are read by header, not position (they can be reordered, and extra columns such as an employee number are allowed; unknown headers get a warning). Import accepts what people actually type (`36,5`, `R$ 2.500,00`, `2.500` typed as text, `8h`, `08h30`, Excel times, `S`/`X`/`Sim`), creates roles that appear only in `Funcionários` (with fresh ids, so a second import never collides), caps hours at the legal limit in force, and never rejects the whole file for one bad cell: it fixes or skips the cell and lists every change by sheet and row (also repeated names, a fixed day off on an unavailable day, clamped values and rows beyond 500). A file without the `Funcionários` sheet, larger than 5 MB or that is not `.xlsx` is refused with a message. Importing over an existing registration asks for confirmation and can be undone.

**Schedule** (`escala-5x2.xlsx`): `Escala` (every week of the cycle, one row per person, coloured cells), `Cobertura` (present/required per role and day, with gaps) and `Resumo` (days and hours per week, monthly overtime, night hours and cost per person).

Sheet names, column headers, labels and instructions live in `form-text.json` → `spreadsheet`.

## Architecture

```
src/
  db/                 JSON database: labour rules, regimes, sectors/activities, sources and texts
  repositories/       read the database and resolve the version in force on the reference date
  services/           scheduling engine and business rules (one responsibility each) + container.js
  context/            services (ServicesProvider) and feedback (confirmation dialog, toasts)
  hooks/              useServices, useFeedback, usePersistentState, useAnimatedNumber, useFormText
  lib/                dates, time, demand, holidays, numbers, templates, download, xlsx, ics, backup
  components/ui/      generic UI: fields, callouts, explainers, tables, tabs, dialog, toasts, icons
  components/layout/  header, hero, rules, method, sources, footer
  features/wizard/    stepper, navigation, live summary, step list (steps.js)
  features/steps/     one folder per step
  features/scenarios/ saved scenarios, comparison, backup and the result's tool tabs
scripts/validate-db.mjs   database validation run before every build (exports validateDb, tested)
scripts/check-links.mjs   weekly check of the source links (never blocks a deploy)
```

- **Single responsibility:** `LimitsService` (weekly/daily limits, breaks, overtime cap for a date, regime and activity), `SectorService` (activity defaults, allowed regimes, Sunday rotation, notes), `RestDayPlanner` (which days each person works), `ShiftPlacementService` (turns of a day, lending between turns, overtime), `AlternatingPlanner` (12x36), `ScheduleBuilder` (the whole cycle), `OvertimeService` (monthly hours and cost), `ComplianceService` (independent legal check of the result), `StaffingAdvisor` (unavoidable hires, hires for zero overtime and the cheapest option between them), `SpreadsheetService` (spreadsheet models and import), `FormDefaultsService` / `FormStateService` (initial form, restoring stored data), and `ScheduleCalculator`, which only orchestrates them.
- **Open/closed:** new sectors, activities, regimes, rule stages and texts are added to the database, not to the code.
- **Liskov:** every repository extends `VersionedRepository` and resolves versions the same way.
- **Interface segregation:** components receive only the data they use.
- **Dependency inversion:** services receive repositories in their constructor; the UI receives services through `ServicesProvider`. `repositories/database.js` is the only module that knows the data comes from JSON files, and `lib/xlsx.js` the only one that knows about Excel.

### Interface

- **Tailwind CSS 4** (`@tailwindcss/vite`). Colours are semantic tokens (`bg-surface`, `text-muted`, `border-line`, `bg-brand`…) defined as CSS variables in `src/index.css`, with a dark palette that follows the system setting. A few component classes (`card`, `btn`, `input`, `panel`, `badge`) live in `@layer components`.
- **Font Awesome** (free solid icons, imported one by one in `components/ui/icons.js`). No emoji. Icons are decorative (`aria-hidden`) unless they stand alone, in which case `Icon` takes a `label`.

### Accessibility

Target: WCAG 2.1 AA.

- Text contrast at least 4.5:1 in light and dark mode; links in text are underlined; status never relies on colour alone (cells say "Folga", "Fechado", "+2h hora extra", "falta 3h36").
- Native controls everywhere: radio cards, checkboxes, selects, `<dialog>` for confirmations (focus trapped and returned, Esc closes, the safe button is focused for destructive actions).
- Week tabs follow the WAI-ARIA tabs pattern (arrows, Home, End); employee cards are disclosure buttons with `aria-expanded`.
- Every field has a label; hints and errors are linked with `aria-describedby` and `aria-invalid`; blocking messages use `role="alert"`; results, toasts and import reports are announced through live regions.
- Skip link, visible focus ring, focus moves to the step heading when the step changes and to the section after an in-page link.
- `prefers-reduced-motion` turns off animations and smooth scrolling; touch targets are at least 40 px.
- Print stylesheet: landscape, every week of the cycle, without navigation.

The end-to-end check used during development runs axe-core (WCAG 2 A/AA and best practices) on every step, in light and dark mode, with no violations.

## How the schedule is built

1. **Turns and demand.** For each role and day, the opening window is split into the fewest turns of one full working day (work + break) that cover it. Demand is the role's minimum all day, or the band's count where there is one (`lib/demand.js`). The i-th person needed at a moment is a "layer" that gets the fewest turns covering the hours where demand exceeds i: without bands every layer takes every turn (`minStaff × turns`); a lunch band adds only the turn that covers lunch.
2. **Home turns.** Each person gets a home turn (opening, middle or closing), in proportion to each turn's weekly need and to their preference; minors (and anyone who may not do overtime) go to turns without night hours.
3. **Rest days.** `RestDayPlanner` plans the whole role week by week with rules it never breaks: closed days, unavailable days and the fixed day off are rest days; nobody works more than `7 − rest days` days a week nor more than 6 days in a row, across weeks too (OJ 410 TST); the Sunday off rotates (every 3 weeks in commerce, 4 elsewhere, 7 before the ordinance; every other Sunday for women, CLT art. 386, which may double the cycle); between two shifts there are 11 hours, plus 24 hours for each rest day in between (weekly rest of 35 h, Súmula 110 TST), measured with each turn's times on each day. Someone works another turn on a day only when that covers a hole. A greedy start is improved with one- and two-person swaps, then every week boundary (the end of the cycle back to its start included) is replanned jointly when one of its two weeks is short. Saturdays and Sundays worked are shared between people.
4. **Placement.** On each day, the people with the longest working day hold the turn's layers (a part-time contract does not leave a hole a full-time colleague would have covered). To fill a hole someone may be lent to another turn if the rest before and after still holds. What is left is covered with overtime from the neighbouring turn: up to 2 hours a day counting the reduced night hour, up to a 10-hour day, within the person's weekly allowance (none for minors and part-time contracts of 26 to 30 h; up to 6 h for part-time up to 26 h, CLT art. 58-A) and with the break recomputed for the longer day (art. 71). Breaks are staggered among the people on the same turn, and the result reports how much minimum coverage is missing during them.
5. **Night work.** The night period is 22:00–05:00 (farm work: 21:00–05:00 in crops and 20:00–04:00 in livestock, 25%, no reduced hour). Every 52m30s at night counts as 1 hour: the extra minutes count as "structural" overtime that hiring does not remove. Someone who works the whole night and carries on after 5:00 keeps the premium (Súmula 60, II).
6. **12x36.** Shifts have fixed times taken from the longest window (two of 12 h; on a window between 12 and 24 h they overlap, with a note). Each post is a "line" of shifts lived in order, and people take turns on it: with 4 doormen, A 7h–19h, B 19h–7h, C 7h–19h, D 19h–7h; with 5, each works one shift in 5 and the average drops to 33.6 h, which settles the 40-hour stage without overtime. There are always 36 hours of rest. With a collective agreement, the average above 40 h is compensated; without one, it is paid. Holidays and the night extension are already covered by the pay (art. 59-A, sole paragraph), and the break is treated as indemnified.
7. **Manual edits and absences.** Absent people are left out of planning. Edits made on the grid are applied last and that day's coverage is measured again.
8. **Check and advice.** `ComplianceService` checks the finished schedule again without trusting the planner: rest days (or their average over the cycle, with an agreement), daily and weekly limits, overtime cap and the 10-hour day, breaks, 11 hours and the 35-hour weekly rest, days in a row, Sunday rotation (every other week for women), minors, part-time overtime, 36 hours in 12x36 and holidays worked. `StaffingAdvisor` rebuilds each role with extra people to find how many hires are unavoidable (binary search), how many remove all avoidable overtime (stopping when more people stop helping), the minimum team and the business's monthly cost of each size: new hires (full-time salary from the role's hourly average, never below the minimum wage, plus charges, benefits and admission ÷ 12) + overtime, paid-rest reflex, night premium, holidays and the indemnified break, with charges + indirect cost.

Costs: an hour is the salary over the contract's divisor (weekly hours × 5, at most the legal one: 220, 210 or 200), never less than the minimum wage's hour. The paid-rest reflex is the ratio of Sundays and holidays to the other days of the next 12 months (Súmula 172). Holidays worked, when the business opens, are paid double (Súmula 146); in commerce that needs a collective agreement (Lei 10.101/2000, art. 6-A).

The test suite builds every activity × regime × amendment stage with teams around the suggested size and confirms there is no legal error, and each rule has a test where a schedule written by hand breaks it and the warning shows up.

## The database (`src/db`)

| File | Content |
|---|---|
| `labor-rules.json` | workweek per stage (44 → 42 → 40 h, rest days, daily limit, divisor), overtime cap and premium and the 10-hour day, breaks, weekly rest and days in a row, Sunday rotation (and women's), night period, part-time, minors, paid-rest reflex, default hiring costs, the indemnified 12x36 break, minimum wage per year, default indirect cost of overtime. `provisional: true` marks values not yet final (the 8h24 of the STF injunction, the 2027 minimum wage), shown with a caveat |
| `regimes.json` | schedule types: `5x2`, `12x36` (alternating), `revezamento` (6-hour turns) |
| `sectors.json` | sectors → activities with default hours, roles with `minStaff` (and optional `bands`: `from`, `to`, `staff`), allowed regimes, Sunday rotation, activity limits (e.g. call centres) and their own night period (`nightWork`, e.g. farm work) |
| `sources.json` | legal sources and how they are grouped on the page |
| `content.json` | callouts, explainers, method cards, compliance issue texts, labels, footer |
| `form-text.json` | step titles and intros, day names, shift preferences, spreadsheet sheets, columns and instructions |
| `meta.json` | site name, last review date, repository, developer, sister site |

Hours use day keys (`mon-fri`, `sat`, `sun`, `mon-sun`…) and `["HH:MM", "HH:MM"]`; a closing time at or before the opening time means past midnight, and the same time means 24 hours with the shift change at that time.

### Versioning

Any item can carry `validFrom` / `validTo` (YYYY-MM-DD, inclusive). The site uses what is in force on the reference date (today, or `?data=`):

- **Single-value tables** (e.g. `workweek`): the active version with the latest `validFrom`. If nothing is active, the most recent past version is used so the site never breaks.
- **Collections** (sectors, explainers, sources): every active item; when several share the same `id`, the latest wins.

### Common updates

- **New rule stage:** add a version to `workweek` in `labor-rules.json` with its `validFrom`; the site shows the coming change on the result in advance.
- **New activity:** add it to a sector in `sectors.json` with `hours`, `roles`, `regimes` and optional `limits`, `callouts`, `sources`.
- **New text or rule explanation:** add a callout or explainer to `content.json`. Text supports `**bold**`, `[label](source:id)` and `{{variable}}`.
- **New source:** add it to `sources.json` and to a group.

`npm run db:validate` checks real dates, continuity of versions (no gap, no overlap), day keys, times, roles, bands, activity limits and night periods, regimes, callouts, issue codes (from `services/issueCodes.js`), sources and groups, and lists (without failing) provisional versions and tables whose latest version ends in the next 60 days.

## Legal basis and caveats

The rules come from EC 141/2026 and its regulation (decree, Labour Ministry ordinances, Supreme Court decision on the transition), the CLT (arts. 58-A, 59, 59-A, 66, 67, 71, 73, 386, 404, 413), Lei 605/1949 (paid rest and holidays), TST Súmulas 60, 110, 146 and 172 and OJs 396 and 410, Lei 10.101/2000 (Sundays and holidays in commerce), NR-17 (call centres), Lei 5.889/1973 (rural work) and LC 150/2015 (domestic work). The regulation is still moving and sector-specific regimes are pending in Congress: check the official texts listed on the site before relying on a value, and the category's collective agreement, which may set different rules. The 8h24 day comes from an STF injunction not yet confirmed by the full court. The site is a planning aid, not legal advice.

## Deploy

Pull requests and pushes to `main` run lint, database validation, tests and build (`.github/workflows/ci.yml`, cancelling older runs of the same branch). Every Monday, `links.yml` checks the source links. Every push to `main` builds and publishes to GitHub Pages (`.github/workflows/deploy.yml`); the build reads the Pages base URL so assets work under `/escala-5x2/`. Pages must use **GitHub Actions** as its source (Settings → Pages).
