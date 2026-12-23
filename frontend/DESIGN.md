# Travel Manager — Design Rules Book

> **Version:** 1.0  
> **Stack:** Plain JavaScript PWA · CSS files · iOS-first · Lucide icons  
> **Purpose:** Single source of truth for all visual decisions. Every component, screen, and interaction must conform to these rules. When in doubt, default to simplicity, clarity, and native iOS conventions.

---

## Table of Contents

1. [Core Principles](#1-core-principles)
2. [Design Tokens](#2-design-tokens)
   - 2.1 [Color System](#21-color-system)
   - 2.2 [Typography](#22-typography)
   - 2.3 [Spacing](#23-spacing)
   - 2.4 [Border Radius](#24-border-radius)
   - 2.5 [Shadows](#25-shadows)
   - 2.6 [Motion & Animation](#26-motion--animation)
3. [Component Rules](#3-component-rules)
   - 3.1 [Tab Bar](#31-tab-bar)
   - 3.2 [Days](#32-days)
   - 3.3 [Boarding Pass](#33-boarding-pass)
   - 3.4 [Hotel Card](#34-hotel-card)
   - 3.5 [Menus](#35-menus)
   - 3.6 [Inputs & Controls](#36-inputs--controls)
4. [Screen Rules](#4-screen-rules)
   - 4.1 [Trips](#41-trips)
   - 4.2 [Screen Titles](#42-screen-titles)
   - 4.3 [Today](#43-today)
   - 4.4 [Upcoming](#44-upcoming)
   - 4.5 [Days by Country](#45-days-by-country)
   - 4.6 [Calendar View](#46-calendar-view)
   - 4.7 [Map](#47-map)
5. [Global Implementation Rules](#5-global-implementation-rules)

---

## 1. Core Principles

- **iOS-native feel.** Follow Apple Human Interface Guidelines wherever possible.
- **Content first.** UI chrome should recede. Data — routes, times, dates — is always the hero.
- **Consistent depth.** Use the three-level background system (Primary / Secondary / Tertiary) rigorously. Never invent a fourth level.
- **Touch-first.** Every interactive target must be at minimum 44 × 44px (Apple HIG minimum).
- **One accent.** Blue is used exclusively for actions, active states, and links. Never decorative. It has two tokens: `--accent-blue` under white text, `--text-link` for blue text and icons.
- **Readable.** Text has at least 4.5:1 contrast on the surface it sits on, icons 3:1. `test/contrast.test.js` computes it from the tokens; add a pair there when you use a colour on a new surface.
- **Purposeful motion.** Animations communicate state, not decoration. Maximum 300ms duration.
- **Token-only styling.** No raw hex values or arbitrary pixel values in CSS. Always use a token variable.

---

## 2. Design Tokens

All tokens are defined as CSS custom properties in `tokens.css`. The other CSS files reference tokens exclusively via `var(--token-name)`.

### 2.1 Color System

#### Backgrounds

| Token | Value | Usage |
|-------|-------|-------|
| `--bg-primary` | `#1C1C1E` | Screen background, page root |
| `--bg-secondary` | `#2C2C2E` | Cards, modals, bottom sheets |
| `--bg-tertiary` | `#3A3A3C` | Inputs, inner cells, secondary cards |
| `--bg-elevated` | `#48484A` | Popovers, tooltips |

#### Accent & Semantic

| Token | Value | Usage |
|-------|-------|-------|
| `--accent-blue` | `#0072E5` | Fills under white text only: primary buttons, active year, switch that is on |
| `--accent-teal` | `#30B0C7` | Hotel cards **only** — never used outside hotel context |
| `--hotel-tint` | `rgba(48, 176, 199, 0.16)` | Background of a hotel card, on `--bg-primary` |
| `--color-green` | `#30DB5B` | Success states |
| `--color-orange` | `#FFB340` | Late flights, warnings, offline banner |
| `--color-red` | `#FF9088` | Errors and over-limit values, as text or icon |
| `--red-fill` | `#D92D20` | Destructive buttons, under white text |
| `--status-on-time` `--status-late` `--status-cancelled` | green, orange, red | Live flight status and times |

#### Text

| Token | Value | Usage |
|-------|-------|-------|
| `--text-primary` | `#FFFFFF` | All main content text |
| `--text-secondary` | `rgba(235, 235, 245, 0.7)` | Labels, metadata, placeholders, zero values, inactive tabs. The only grey: it is readable on every surface |
| `--text-link` | `#6CB4FF` | Blue text and icons, active tab, focus rings |

#### Structural

| Token | Value | Usage |
|-------|-------|-------|
| `--separator` | `rgba(255, 255, 255, 0.08)` | Lines and borders between sections |
| `--overlay` | `rgba(0, 0, 0, 0.5)` | Modal and sheet overlays |
| `--bar` | `rgba(28, 28, 30, 0.85)` | Tab bar and map attribution, over content |

---

#### Passenger Colors

Each Passenger has one color on every screen: `--person-1` to `--person-8`. `src/people.js` assigns them in the order Passengers first appear in the exported Trips by record creation time, so adding a flight never changes someone's color. The ninth Passenger gets the first color again. A name that is not in the export is `--text-secondary`.

- Names to choose from, in the forms and the Passenger filters, are sorted by `byUse()`: the most flights, trains and hotels first, then by alphabet.
- `passengerChip(name)` renders the chip: the name in its color on a 12% tint of it.
- `personColour(name)` gives the CSS value for anything else, such as a dot or a line. Always show the name too.
- A new color must pass `test/contrast.test.js`: readable, and unlike the other people, actions, hotels and warnings.

---

#### Country Calendar Color Palette

Country colors used in the calendar day-cell backgrounds are assigned **dynamically at runtime**. The app must not hardcode a fixed country-to-color mapping.

**Assignment rules:**

1. Define a palette of 12 distinct muted colors as tokens (`--country-palette-1` through `--country-palette-12`).
2. At runtime, when loading a user's travel data for a given year, assign palette slots to countries in the order they are **first encountered chronologically**.
3. Store the resulting `{ countryCode: paletteIndex }` mapping in app state for the duration of the session. The same country must always render with the same color within a single session.
4. If a user has visited more than 12 countries, cycle the palette from slot 1. No country is ever left without a color.
5. The mapping is **not persisted** between sessions — it is recalculated fresh on each load.
6. The color legend in the calendar view is built from this runtime mapping, not from a static list.

**Palette tokens:**

| Token | Value | Notes |
|-------|-------|-------|
| `--country-palette-1` | `rgba(48, 176, 199, 0.30)` | Teal |
| `--country-palette-2` | `rgba(90, 140, 255, 0.30)` | Blue |
| `--country-palette-3` | `rgba(255, 149, 0, 0.25)` | Orange |
| `--country-palette-4` | `rgba(255, 69, 58, 0.25)` | Red |
| `--country-palette-5` | `rgba(191, 90, 242, 0.25)` | Purple |
| `--country-palette-6` | `rgba(100, 210, 100, 0.25)` | Green |
| `--country-palette-7` | `rgba(255, 214, 10, 0.25)` | Yellow |
| `--country-palette-8` | `rgba(255, 100, 130, 0.25)` | Pink |
| `--country-palette-9` | `rgba(50, 200, 180, 0.25)` | Mint |
| `--country-palette-10` | `rgba(180, 140, 90, 0.25)` | Tan |
| `--country-palette-11` | `rgba(130, 180, 255, 0.25)` | Sky |
| `--country-palette-12` | `rgba(200, 100, 60, 0.25)` | Terracotta |

> **Important:** These colors are intentionally muted (low alpha) so the day number remains clearly legible on top. Do not increase opacity values.

---

### 2.2 Typography

**Font stack:**
```css
font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", sans-serif;
```

> Do not import Google Fonts or any external typeface. The SF Pro system stack renders natively on iOS Safari and falls back gracefully elsewhere.

#### Type Scale

| Token | Size | Weight | Usage |
|-------|------|--------|-------|
| `--font-size-tab` | `11px` | `500` | Tab labels only. No other text goes below 12px |
| `--text-caption` | `12px` | `400` | Section labels, passenger pills, status badges, tiny metadata |
| `--text-footnote` | `13px` | `400` | Secondary metadata, airline names, PNR codes |
| `--text-subheadline` | `15px` | `400 / 600` | Body text, button labels, time values |
| `--text-body` | `17px` | `400` | General UI text, dropdown values |
| `--text-title3` | `20px` | `600` | Card titles, country names |
| `--text-title2` | `22px` | `700` | Screen section headings |
| `--text-title1` | `28px` | `700` | Airport/route codes, large titles |
| `--text-largeTitle` | `34px` | `700` | Screen page titles (e.g. "Days by country") |

#### Special Typography Rules

- **Airport codes and times** on a boarding pass: see [3.3](#33-boarding-pass). Codes are always uppercase. Never apply `text-transform: uppercase` — codes are stored and rendered as uppercase strings.
- **Labels** are in sentence case, never in capitals.

---

### 2.3 Spacing

All spacing uses a **4px base grid**. Never use arbitrary values.

| Token | Value | Usage |
|-------|-------|-------|
| `--space-1` | `4px` | Icon internal padding, micro gaps |
| `--space-2` | `8px` | Between icon and label, tight gaps |
| `--space-3` | `12px` | Between rows inside a card |
| `--space-4` | `16px` | Standard card padding (horizontal) |
| `--space-5` | `20px` | Preferred card padding, section gaps |
| `--space-6` | `24px` | Between cards in a list |
| `--space-8` | `32px` | Screen-level section separation |
| `--space-10` | `40px` | Large vertical breathing room |

---

### 2.4 Border Radius

| Token | Value | Usage |
|-------|-------|-------|
| `--radius-sm` | `8px` | Month cells |
| `--radius-md` | `12px` | Inputs, dropdowns |
| `--radius-lg` | `16px` | Boarding passes, hotel cards, cards on Days, Map and Users |
| `--radius-xl` | `20px` | Map container |
| `--radius-pill` | `100px` | Status badges, passenger pills, year toggles, stat pills |

---

### 2.5 Shadows

| Token | Value | Usage |
|-------|-------|-------|
| `--shadow-card` | `0 2px 12px rgba(0,0,0,0.4)` | Default card elevation |
| `--shadow-elevated` | `0 8px 24px rgba(0,0,0,0.5)` | Modals, sheets, dropdowns |
| `--shadow-map` | `0 8px 32px rgba(0,0,0,0.5)` | Map container |
| `--shadow-badge` | `0 2px 8px rgba(0,0,0,0.3)` | Map route badges |

---

### 2.6 Motion & Animation

| Token | Value | Usage |
|-------|-------|-------|
| `--duration-fast` | `120ms` | Button press scale, icon color change |
| `--duration-normal` | `200ms` | Toggle switch, pill state change, year selector |
| `--ease-default` | `ease-out` | All transitions unless specified otherwise |

**Rules:**

- **Button/tab press:** `scale(0.92)` on `:active`, back to `scale(1.0)` on release. Duration `120ms ease-out`.
- **Card expand/collapse:** height transition `250ms ease-in-out`. Use explicit height values, not `max-height` hacks, where possible.
- **Toggle switch:** thumb position and track color both transition at `200ms ease-out` simultaneously.
- Respect `prefers-reduced-motion`: `styles.css` turns every transition and animation off.
- Never animate color alone without also transitioning `opacity` or `transform` — isolated color transitions feel abrupt on iOS.

---

## 3. Component Rules

### 3.1 Tab Bar

| Property | Value |
|----------|-------|
| Markup | One `<nav class="tab-bar">` for all sizes; the active tab has `aria-current="page"` |
| From 900px | In the page, under the header |
| Below 900px | `fixed`, bottom `0`, full width, `z-index: 100` |
| Height below 900px | `--tabbar`: `64px` plus `env(safe-area-inset-bottom)`. `#app-panel` keeps the same height free below the page |
| Background | `--bar` with `blur(20px) saturate(180%)` |
| Border top | `1px solid rgba(255,255,255,0.08)` |
| Tab icon size | `24px` |
| Tab label size | `11px`, weight `500` |
| Active color | `--text-link` on `--accent-soft-15` |
| Inactive color | `--text-secondary` |
| Press animation | `scale(0.92)` on tap, `120ms ease-out` |
| `-webkit-tap-highlight-color` | `transparent` on all tab items |

#### Tab Mapping

| Tab | Icon (Lucide) | Active variant |
|-----|---------------------|----------------|
| Trips | `Plane` | `Plane` |
| Days | `CalendarDays` | `CalendarDays` |
| Upcoming | `ArrowRight` | `ArrowRightCircle` |
| Today | `MapPin` | `MapPinned` |
| Map | `Map` | `Map` |
| Users | `User` | `UserCheck` |

---

### 3.2 Days

A day is a heading with boarding passes and hotel cards under it. `daySection()` in `src/rows.js` builds it for Trips, Upcoming and Today. Flights and hotels differ in **shape**, not only in color, so that they can still be told apart when they are past and grey.

| Element | Spec |
|---------|------|
| Heading | `"Tue 22 Dec 2026"`, with `"Today, "` or `"Tomorrow, "` before it. `15px`, weight `600`, `--text-secondary`, sticky on `--bg-primary` |
| Space | `16px` between passes and cards, `32px` between days. At most `560px` wide |
| Pass, card | A native `<details class="row">`. The whole closed one is the tap target; `⋯` in `--text-link` shows that there is more. Opened, it grows; Escape closes it. It stays open when the list is redrawn (`drawRows()`) |
| Past | Text in `--text-secondary`, plus a hidden "Past". Passengers' colors and the hotels' teal stay. Never opacity, which breaks the contrast |

A status shows only when it says something: no "Upcoming".

---

### 3.3 Boarding Pass

The signature of the app: one pass per route, for everyone on exactly those flights or trains. `boardingPasses()` in `src/passes.js` puts them together, `boardingPass()` in `src/flightCards.js` draws them.

```
 LX 794, LX 367           Swiss       opened:
 PMI      ─── ✈ ───         CDG       LX 794              Swiss
 14:20       1 stop       19:20
 Palma         ZRH        Paris       14:20  o  Palma (PMI)
◖- - - - - - - - - - - - - - - ◗      16:40  o  Zurich (ZRH)
 (Anna)                   ⋯         [ Layover 40m in ZRH ] ...
                                      PNR ABC234  Copy
```

- **Closed:** the whole route on `--bg-secondary`: first departure, last arrival, and between them `"1 stop"` with its airport. Codes `32px`, bold; times `20px`, weight `600`, tabular figures. The total time shows only when both timezones are known.
- **Stub:** below a dashed perforation with two punched notches: one `passengerChip()` per Passenger, and on Upcoming the Trip's name.
- **Opened:** first the route: each flight with its times and airports, and between two flights the Layover on `--bg-tertiary`. A flight on a later day names it. Then what was booked: the PNR with Copy, and Edit flight / Delete flight for each flight. With several bookings, whose each one is.
- **Who shares a pass:** a Connection is the rule in `GLOSSARY.md`, for each Passenger separately (`connections()`). People who part after a flight have a pass each; opened, it says `"Also on this flight: Ben"`.
- **The same flight** saved twice, e.g. under two PNRs, is one flight: same number, local departure day and airports; where an airport is not known, also the same departure time (`flightKey()`, also used by the Map and the statistics).
- **Times belong to the flight:** Edit flight corrects them, the airline and the airport names for every booking of it (`backend/src/repositories/sameFlight.js`); another number, airport or day moves only that booking. Where bookings were saved with different times all the same, the closed pass says so in `--color-orange`: `"Saved for Ben: 15:20 to 17:35"`.
- **Arrival on another day:** `"+1"`, `"+2"` or `"-1"` next to the time, from the local days, with a hidden text such as "next day".
- **Trains:** the same pass (`src/passWords.js` has the words). A station has no code, so its name stands there, `17px`, and wraps; it is never cut. A train instead of the plane, `"1 change"` instead of `"1 stop"`, `"Booking reference"` instead of `"PNR"`. A pass is all flights or all trains.
- **Copy** buttons say "Copied", or "Could not copy", for two seconds (`copyButton()` in `src/rows.js`).

---

### 3.4 Hotel Card

Flat, on `--hotel-tint`, left-aligned, without a perforation: a `28px` bed in `--accent-teal`, the name, `"24 Sept to 2 Oct, 8 nights"` and `"1 guest, already paid"`. Opened: the confirmation number with Copy, if there is one, and Edit hotel / Delete hotel.

> **Rule:** Teal (`#30B0C7`) is used exclusively for hotel UI. Never use it in any other context.

---

### 3.5 Menus

A native `<details class="menu">` with `.menu-item` buttons on a `--shadow-elevated` panel. `src/ui.js` closes it on Escape, on a tap elsewhere and once an item is chosen, and then puts the focus back on the menu.

---

### 3.6 Inputs & Controls

#### Dropdown / Select

The native `<select>`, styled in `styles.css`. Never build a custom one: the native control fits the screen, works with the keyboard and always shows its current value.

| Property | Value |
|----------|-------|
| Background | `var(--bg-tertiary)` → `#3A3A3C` |
| Border radius | `var(--radius-md)` → `12px` |
| Height | `48px` |
| Text | `17px`, `var(--text-primary)`. All inputs: below 16px, iOS zooms in on focus |
| Chevron icon | `--chevron`, `18px`, right-aligned |
| Focus ring | `2px solid var(--text-link)`, `offset: 2px`, as on every control |

#### iOS Toggle Switch

One native `<input type="checkbox" role="switch">` inside its `<label class="toggle-row">`, styled in `styles.css`.

| Property | Value |
|----------|-------|
| Tap area | `51px × 44px`, and the whole label row |
| Track size | `51px × 31px`, on and off |
| Thumb size | `27px × 27px`, white, moves `20px` |
| On / off | Track `--accent-blue` / `--bg-elevated` |
| Transition | `200ms ease-out` |

#### Dialogs

Every dialog has an accessible name and `tabindex="-1"`. Opening one focuses its first field with a mouse (`pointer: fine`), and the dialog itself with touch, so that the keyboard does not cover the form.

| Property | Value |
|----------|-------|
| Buttons | `.overlay-actions`: pinned to the bottom of the dialog, above the home bar, while the content scrolls |
| Dates of a new entry | The first day of the Trip; check-out the day after check-in (`dateDefaults.js`). A date with a time is only offered while its field is used |
| Groups | `<fieldset>` with a `15px`, weight `600` legend: From, To, Passengers, What to share |
| Date and time | A full-width row on phones, or its text is cut off |
| Message | `.form-status` with `role="status"`: its own line, `15px`, `--text-primary`. Says what is wrong and how to fix it |
| Wording | Sentence case. Titles and buttons name the action: "Edit flight", "Save flight" |

#### Names and options to tap

`.choice` in `overlays.css`: a native checkbox (Passengers) or radio button (what to share) inside its `<label>`. The tick shows the state as well as the colour.

| Property | Value |
|----------|-------|
| Size | `min-height: 44px`, `padding: 0 16px 0 12px`, `var(--radius-pill)` |
| Off | `--bg-tertiary`, `--text-primary`, `1px solid var(--separator)` |
| On | Text, border and tick in the Passenger's colour (`--text-link` for options), on a `12%` tint of it |

#### Offline banner

First in the page, above the header, so that it covers nothing: `--ink-on-light` on `--color-orange`.

#### Year Toggle Pills

| Property | Value |
|----------|-------|
| Container | One horizontally scrolling line, `gap: 8px`, newest year first. `renderYears` scrolls the selected year into view |
| Pill size | `min-height: 44px`, `padding: 0 16px` |
| Border radius | `var(--radius-pill)` |
| Selected | `aria-pressed="true"`: `background: var(--accent-blue)`, `color: white`, weight `600` |
| Not selected | `background: var(--bg-tertiary)`, `color: var(--text-secondary)` |
| Transition | `background-color 120ms ease-out` |

#### Buttons

| Type | Background | Text | Height | Radius | Usage |
|------|-----------|------|--------|--------|-------|
| Primary | `--accent-blue` | `white`, `15px`, weight `600` | `44px` | `var(--radius-md)` | Saving a form |
| Tint | `--accent-soft-15` | `--text-link`, `15px`, weight `600` | `44px` | `var(--radius-md)` | Add flight, Add train, Add hotel |
| Ghost | `transparent` | `--text-secondary`, `13px` | `44px` | `var(--radius-md)` | Edit and Copy in an opened row; Delete there is `--color-red` |
| Text-only | `transparent` | `--text-link`, `15px` | `auto` | none | Calendar view, List view toggles |
| Danger | `--red-fill` | `white`, `15px`, weight `600` | `44px` | `var(--radius-md)` | The confirming button of a delete |

---

## 4. Screen Rules

### 4.1 Trips

The app header is one quiet line: the app's name and the Menu (user, Admin badge, Export, Import, Settings, Sign out). On a 390x844 phone the first boarding pass is fully visible without scrolling.

| Element | Spec |
|---------|------|
| Heading | The selected Trip's name, `28px`, bold, with `--chevron` in `--text-link`. A transparent native `<select>` lies over it and switches the Trip |
| Below | Its dates and `"4 flights, 2 trains, 1 hotel"`, `15px`, `--text-secondary`. |
| Passenger filter | Under the dates, only with two or more Passengers on the Trip: `"Everyone"` and a `.chip-button` per name in their color, most used first. The chosen name is filled with that color under `--ink-on-light`, `"Everyone"` with `--bg-elevated`; the others are outlines. One scrolling line to the edge of the screen on phones, wrapping from 900px (`src/tripFilter.js`) |
| One Passenger chosen | Their passes, whole, with all who are on them, their hotels, and the counts of those. What has no Passenger is mentioned under the days: `"Not shown: 1 hotel without passengers."` Saving something they are not on, or merging a Trip, goes back to Everyone. The choice stays for the next Trip only if they are on it with others |
| Under the days | `"Shared with …"`, a `.hint`, only when it is shared |
| `⋯` menu | New trip, Share, Rename, Merge, Delete, Show past trips. Only the Owner sees Share, Rename, Merge and Delete, and Merge needs a second Trip of their own |
| Add flight, Add train, Add hotel | Side by side, `.btn-tint` |
| Add train | From, To, date and time. Stations are offered as buttons below the field, not in a `<datalist>`, which hides "Zürich HB" from "Zurich". Then the trains that were found as buttons, at least `56px` high. Another date or time after that searches again by itself; Enter there searches too. By hand is always one tap away, and opens by itself when a search fails. Credits Transitous and OpenStreetMap |
| Statistics | A closed `<details>`, below everything else |

**Beside the Trip, from 900px** (`tripSide.js`, `tripSide.css`): what a list by day cannot show. Phones do without. It stays in view while the days scroll.

| Element | Spec |
|---------|------|
| Map | This Trip only, `300px` high: flights solid, trains dotted, in `--text-link`. A picture that cannot be moved; the OpenStreetMap tiles are turned dark by a filter |
| Way back | A `.hint` under the map while the Trip is not over: who does not end in the city where they started, `"No way back to Frankfurt yet: Anna, Ben"` |
| Nights | A bar for each time away from home, one part per night: `--accent-teal` with a hotel, a dashed grey outline without, orange for nights still ahead in a Trip that has a hotel (`"3 still without a hotel"`), a thin line on the way. Home is where someone's first flight or train leaves. Nothing is claimed where the Trip does not say that someone was away, nor for more than 14 nights in a row without any hotel (`tripNights.js`) |
| Booking codes | Each once, what it books, and Copy |
| One Passenger chosen | All of it is theirs only. What has no Passenger is not on the map or among the codes, but counts as a way back or a hotel they may have |

---

### 4.2 Screen Titles

`.screen-title` on Days, Upcoming, Today and Map: `28px` to `34px` with the width, bold.

---

### 4.3 Today

Today and tomorrow, each day with its boarding passes (not dimmed, as a flight may be late). At the bottom of each pass, also a closed one, the live status of each flight:

| Element | Spec |
|---------|------|
| Revised or predicted time | Under the scheduled one, `12px`: `"07:05 late"` in `--status-late`, `"14:12 early"` in `--status-on-time`. Nothing while it is as scheduled |
| Status | In words and color, only once it is known. Not shown if it was looked up for another day |
| In a Connection | The flight number, and the times at the airports between, which the closed pass leaves out |
| Terminal, desk, gate, take-off, landing, belt | Only what is known |
| Refresh status | Dimmed during the cool-down, with `"Next update possible in 11 min."` beside it. A failure stands there too |

A train shows its time now, status and platforms the same way, and when they were last updated. It can be refreshed at any time. Without live data: `"No live status for this train"`. A train typed by hand without a location has no Refresh button.

How many lookups the data source still allows stands in Settings.

---

### 4.4 Upcoming

The Passenger filter, then the days with their boarding passes. Each pass names its Trip. Past flights and trains show with "Show past trips".

---

### 4.5 Days by Country

#### Screen Header

| Element | Spec |
|---------|------|
| Page title | `"Days by country"` in `.screen-title`: `34px` (`28px` on the narrowest phones), bold. The Map uses the same |
| Passenger dropdown | See [Dropdown spec](#dropdown--select). `"Calendar view"` / `"List view"` stands to its right, text-only, `--text-link` |
| Year toggle | See [Year Toggle Pills](#year-toggle-pills). On its own line |
| Passenger line | The Passenger's chip in their color, and one sentence: what a full bar means, or what a split color means |

#### Country

Countries are sections with a separator between them, not cards. Most days first, ties by name.

| Element | Spec |
|---------|------|
| Country name | `20px`, bold, `var(--text-primary)`, LEFT |
| Total days | `"153 of 183 days"`, `15px`, weight `600`, RIGHT. Over 183: `"212 of 183 days, 29 over"` in `--color-red` |
| Progress bar | `6px` high, `var(--bg-tertiary)`. Its end is the 183-day mark. Fill: `--text-secondary`, width `min((days / 183) * 100%, 100%)`; `--color-red` when over |
| Months | A table with one row of 12 months. Days: `13px`, weight `600`, on `var(--bg-tertiary)`. A month without days has no box and no number. Month names are one letter up to 480px wide |

> **183 days** is half a year. The app counts days; it says nothing about tax or law.

---

### 4.6 Calendar View

#### Layout

| Element | Spec |
|---------|------|
| Months | As many side by side as fit at `280px` each: 1 on a phone, 2 on a tablet, 3 on a desktop. Name: `20px`, weight `600` |
| Color legend | One horizontally scrolling line: a `16px` swatch in the country's color, the country name (`13px`, `var(--text-primary)`) and its flag. Built from the **runtime country-to-palette mapping**. The only **sticky** part of the screen, so nothing overlaps it |
| Week row labels | `"M T W T F S S"`: `12px`, `var(--text-secondary)` |

#### Day Cells

| Property | Spec |
|----------|------|
| Size | A square, a seventh of the month's width. Not tappable |
| Background | Assigned `--country-palette-N` color from the runtime mapping. No data: `var(--bg-tertiary)` |
| Day number | `12px`, `var(--text-primary)` if has data. `var(--text-secondary)` if no data |
| Flag emoji | Bottom right, `12px` to `16px`, so that color is not the only sign |
| Spoken label | Date and country, and on a travel day where it started: `"Monday 2 February: Spain, from Germany"` |
| Today marker | `2px` white line inside the cell |
| Border radius | `var(--radius-sm)` → `8px` |
| Travel day (split) | A hard diagonal split between the colors of the two countries. After a night on the way, that is the day of arrival |

---

### 4.7 Map

| Element | Spec |
|---------|------|
| Filters | Title, Passenger and Route side by side, then the years. With a Passenger selected, `"Next departure"` stands right of the title |
| Map container | Height `60svh`, at least `320px`. `var(--radius-xl)`, `box-shadow: var(--shadow-map)` |
| `"Hide badges"`, `"Full screen"` | On the map, top right: `var(--bg-secondary)`, `--text-link`, `13px`, `var(--radius-pill)`, `44px` high |
| Full screen | The map covers the whole screen, header and tab bar included, inside the safe areas. The page behind does not scroll and cannot be reached with the keyboard. `"Exit full screen"`, Escape, another tab and signing out close it |
| Route colors | With all Passengers: one color per route. With one Passenger: their color on a dark edge, because people's colors are made for dark surfaces |
| Trains | A dashed line from station to station, in the same colors. The badge says `"by train"`, the popup names the stations. A station without a location is named below the filters |
| Attribution bar | `background: rgba(28,28,30,0.85)` + `backdrop-filter: blur(20px)`. `12px`, `var(--text-secondary)` |
| Route badges | `white`, `var(--radius-pill)`, at least `44×44px` and as wide as their text, `box-shadow: var(--shadow-badge)`. Count: `17px`, bold. Below it the airports flown (`"FRA→EWR"`) or `"3 routes"`: `12px`, `--ink-on-light-muted`. Badges that would overlap are merged or left out |
| Current location | A plane or train emoji where the selected Passenger last arrived |

---

## 5. Global Implementation Rules

### 5.1 CSS Architecture

1. All design tokens live in `tokens.css` as CSS custom properties on `:root`. Never duplicate token values.
2. The other CSS files only reference `var(--token-name)`. No raw hex values. No hardcoded pixel values outside the token spacing scale.
3. `styles.css` handles: `box-sizing: border-box` on `*`, body `background`/`color`/`font-family`, smooth scrolling, and safe-area utility classes.
4. Safe area utility classes:

```css
.safe-area-top    { padding-top:    env(safe-area-inset-top);    }
.safe-area-bottom { padding-bottom: env(safe-area-inset-bottom); }
```

### 5.2 Touch & Accessibility

- Every interactive element must have a minimum `44 × 44px` tap target. Use `padding` to expand tap areas without changing visual size.
- All icon-only buttons (trash, etc.) must have an `aria-label` attribute.
- Color is **never** the sole indicator of meaning. Status badges always include a text label alongside their color.
- Apply `-webkit-tap-highlight-color: transparent` on all interactive elements.
- Disable `user-select` on non-text UI elements to prevent accidental text selection on long press.

### 5.3 Token Usage Rules

| ✅ Do | ❌ Do not |
|-------|----------|
| `color: var(--text-primary)` | `color: #FFFFFF` |
| `background: var(--bg-secondary)` | `background: #2C2C2E` |
| `border-radius: var(--radius-lg)` | `border-radius: 16px` |
| `gap: var(--space-3)` | `gap: 12px` |
| Define new values as tokens first | Use `!important` |
| `z-index` max `200`, document exceptions | Undocumented high `z-index` values |

### 5.4 Accent Color Rules

Blue is used for:
- Primary action buttons
- Active tab indicator
- Active toggle track
- Text links
- Active year pill
- Current location map badge background
- Focus rings

Blue is **never** used for:
- Decorative backgrounds
- Section dividers
- Informational text that is not interactive

### 5.5 Icons

- Take new icons from Lucide, as SVG in the page. The airplane and train are our own.
- Standard sizes: `16px` (inline / label), `20px` (card actions), `24px` (tab bar), `28px` (large feature icons).
- Icons inherit `currentColor` from parent unless a specific override is documented in the component spec above.
- All icon-only interactive elements must have a `44×44px` tap target and an `aria-label`.

### 5.6 Country Color Assignment (Implementation)

```
// Pseudocode — implement in the data layer, not in components

function buildCountryColorMap(travelDays: TravelDay[]): Map<string, number> {
  const map = new Map<string, number>();
  let paletteIndex = 1;

  for (const day of travelDays.sortedByDate()) {
    if (!map.has(day.countryCode)) {
      map.set(day.countryCode, paletteIndex);
      paletteIndex = paletteIndex === 12 ? 1 : paletteIndex + 1;
    }
  }

  return map; // { "CY": 1, "GB": 2, "DE": 3, ... }
}

// In component CSS, resolve the palette index to a CSS variable:
// style={{ background: `var(--country-palette-${colorMap.get(countryCode)})` }}
```

The color map is computed once when travel data loads for a year and used by both the Days by Country screen and the Calendar View. It is **not** stored in localStorage or any persistent storage.

---

*Travel Manager Design Rules Book — v1.0*
