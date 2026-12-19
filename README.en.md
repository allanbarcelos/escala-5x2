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
2. **Funcionamento:** adjusts opening days and hours (past midnight and 24-hour operation included), how many people each role needs at the same time and, optionally, time bands with another number (e.g. 3 waiters from 11:30 to 14:30, 1 doorman from 19:00 to 07:00).
3. **Funcionários:** registers people one by one or in bulk, or downloads the spreadsheet template, fills it and imports it. Per person: name, role, weekly hours, salary (optional; blank means the minimum wage), preferred shift, fixed day off, days they cannot work.
4. **Escala:** gets the schedule for a full cycle of weeks with dates, staff present against staff needed, monthly overtime and its cost, night hours, compliance warnings and, per role, an **overtime or hire?** comparison: how many hires are unavoidable to keep the opening hours, how many remove all overtime, and which option costs least per month (new salaries + overtime + an adjustable indirect cost of overtime for fatigue, sick days and contingencies, 20% by default). Without a salary, the minimum wage is used and the page says so. It can be printed (every week, landscape) or downloaded as an Excel spreadsheet.

## Excel spreadsheets

`SpreadsheetService` turns the form and the schedule into plain spreadsheet models and reads a filled spreadsheet back into the form. `lib/xlsx.js` is the only module that knows the file format: it writes and reads `.xlsx` with ExcelJS, imported dynamically so the 900 kB library is downloaded only when someone imports or exports.

**Template / registration** (`escala-5x2-modelo.xlsx`, `escala-5x2-cadastro.xlsx`):

| Sheet | Content |
|---|---|
| `Instruções` | how to fill it in |
| `Funcionários` | one row per person: name, role (dropdown from `Funções`), weekly hours, monthly salary, preferred shift (dropdown), fixed day off (dropdown), one Sim/Não column per day they cannot work (dropdown) |
| `Funções` | role and how many people at the same time |
| `Faixas` | optional: role, from, to and how many people in that part of the day |
| `Funcionamento` | day, open (Sim/Não), opening and closing time (HH:MM) |
| `Empresa` | sector, activity and schedule type, so an exported registration restores them |

The template already carries the roles and hours of the current form. Import accepts what people actually type (`36,5`, `R$ 2.500,00`, `8h`, `08h30`, Excel times, `S`/`X`/`Sim`), creates roles that appear only in `Funcionários`, caps hours at 44, and never rejects the whole file for one bad cell: it fixes or skips the cell and lists every change by sheet and row. A file without the `Funcionários` sheet, larger than 5 MB or that is not `.xlsx` is refused with a message. Importing over an existing registration asks for confirmation and can be undone.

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
  lib/                dates, time, numbers, templates, download, xlsx adapter, scroll
  components/ui/      generic UI: fields, callouts, explainers, tables, tabs, dialog, toasts, icons
  components/layout/  header, hero, rules, method, sources, footer
  features/wizard/    stepper, navigation, live summary, step list (steps.js)
  features/steps/     one folder per step
scripts/validate-db.mjs   database validation run before every build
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

1. **Turns and demand.** For each role and day, the opening window is split into the fewest turns of one full shift (work + break) that cover it. Demand is the role's minimum all day, or the band's count where there is a time band (`lib/demand.js`). The i-th person needed at a moment is a "layer" that gets the fewest turns covering the hours where demand exceeds i: without bands every layer takes every turn (`minStaff × turns`); a lunch band adds only the turn that covers lunch.
2. **Home turns.** Each person gets a home turn (opening, middle or closing), in proportion to each turn's weekly need and to their preference. Home turns keep the 11 hours between shifts and make the schedule predictable; a person works another turn only on a day when that removes a shortage (step 3).
3. **Rest days.** `RestDayPlanner` plans the whole role week by week: closed days, unavailable days and the fixed rest day are always off; nobody works more than `7 − restDays` days; Sunday off rotates (every 3 weeks in commerce, 4 elsewhere, 7 before the amendment); a person never works two days in a row in turns that leave less than 11 hours between them, Sunday to the next week's Monday included. Switching someone's turn on a day costs less than a shortage and more than any surplus, so it only happens when it fills a hole (e.g. a 24-hour post in 5x2 closes with 5 people, not 6). A greedy start is improved by single and two-person moves, minimising shortage per day and per turn (squared, to spread it), then surplus, and rewarding rest days together.
4. **Placement.** On each day people work their home turn; to fill a hole they may be lent to another turn only if that keeps 11 hours before and after. Remaining holes are covered with overtime by the neighbouring shift (up to 2 hours, again only if legal); what is left is reported as uncovered.
5. **12x36.** Posts (day and night shift × people the demand asks for in each) are held by pairs alternating days, in the order the days are lived: with 4 doormen, A 7h–19h, B 19h–7h, C 7h–19h, D 19h–7h, then A and B again. A short team fills one person per shift before doubling any, and people beyond the posts reinforce the shifts in turn. At 40 hours, the weekly average above the limit is shown as overtime to compensate or pay.
6. **Check and advice.** `ComplianceService` re-checks the finished schedule (rest days, daily and weekly limits, overtime cap, 11 hours including the turn of the cycle, Sunday rotation, unavailable days). `StaffingAdvisor` rebuilds each role with extra unrestricted people to find how many hires are unavoidable (without them not even the allowed overtime covers the opening hours), how many remove all overtime and gaps, the minimum team and, for each size in between, the monthly cost (new salaries at the role's average or the minimum wage + overtime + indirect cost).

The test suite builds every activity × regime × stage of the amendment with teams around the suggested size and asserts there is no legal error.

## The database (`src/db`)

| File | Content |
|---|---|
| `labor-rules.json` | workweek per stage (44 → 42 → 40 h, rest days, daily limit, divisor), overtime cap and premium, breaks, Sunday rotation, night period, minimum wage per year, default indirect cost of overtime |
| `regimes.json` | schedule types: `5x2`, `12x36` (alternating), `revezamento` (6-hour turns) |
| `sectors.json` | sectors → activities with default hours, roles with `minStaff` (and optional `bands`: `from`, `to`, `staff`), allowed regimes, Sunday rotation and activity limits (e.g. call centres) |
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

`npm run db:validate` checks dates, day keys, times, roles, regimes, callouts, issue codes and source references, and lists (without failing) tables whose latest version ends in the next 60 days.

## Legal basis and caveats

The rules come from EC 141/2026 and its regulation (decree, Labour Ministry ordinances, Supreme Court decision on the transition), the CLT (arts. 59-A, 66, 67, 71, 73), Lei 10.101/2000 (Sundays in commerce), NR-17 (call centres), Lei 5.889/1973 (rural work) and LC 150/2015 (domestic work). The regulation is still moving and sector-specific regimes are pending in Congress: check the official texts listed on the site before relying on a value, and the category's collective agreement, which may set different rules. Public holidays are not part of the schedule. The site is a planning aid, not legal advice.

## Deploy

Pull requests and branches other than `main` run lint, database validation, tests and build (`.github/workflows/ci.yml`). Every push to `main` builds and publishes to GitHub Pages (`.github/workflows/deploy.yml`); the build reads the Pages base URL so assets work under `/escala-5x2/`. Pages must use **GitHub Actions** as its source (Settings → Pages).
