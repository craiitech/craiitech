---
name: UAQA Portal
description: Unified Archipelagic Quality Assurance Portal for Romblon State University
colors:
  primary: 'hsl(142 72% 29%)'
  primary-foreground: 'hsl(210 40% 98%)'
  accent: 'hsl(45 93% 47%)'
  accent-foreground: 'hsl(222 47% 11%)'
  background: 'hsl(210 40% 98%)'
  foreground: 'hsl(222 47% 11%)'
  card: 'hsl(0 0% 100%)'
  card-foreground: 'hsl(222 47% 11%)'
  muted: 'hsl(240 5% 96%)'
  muted-foreground: 'hsl(240 4% 46%)'
  destructive: 'hsl(0 84% 60%)'
  border: 'hsl(240 6% 90%)'
  sidebar-background: 'hsl(220 13% 16%)'
  sidebar-foreground: 'hsl(220 14% 94%)'
  sidebar-accent: 'hsl(220 13% 23%)'
  sidebar-border: 'hsl(220 13% 26%)'
typography:
  display:
    fontFamily: 'var(--font-display), var(--font-jakarta), sans-serif'
    fontSize: '1.5rem'
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: '-0.015em'
  headline:
    fontFamily: 'var(--font-display), var(--font-jakarta), sans-serif'
    fontSize: '1.125rem'
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: '-0.01em'
  body:
    fontFamily: 'var(--font-sans), var(--font-inter), sans-serif'
    fontSize: '0.875rem'
    fontWeight: 400
    lineHeight: 1.55
  data:
    fontFamily: 'var(--font-data), var(--font-plex), sans-serif'
    fontSize: '0.875rem'
    fontWeight: 500
    lineHeight: 1.4
  accessible:
    fontFamily: 'var(--font-atkinson), sans-serif'
    fontSize: '1rem'
    fontWeight: 400
    lineHeight: 1.75
    letterSpacing: '0.03em'
  mono:
    fontFamily: 'var(--font-mono), ui-monospace, monospace'
    fontSize: '0.75rem'
    fontWeight: 500
    lineHeight: 1.4
rounded:
  sm: 'calc(var(--radius) - 4px)'
  md: 'calc(var(--radius) - 2px)'
  lg: 'var(--radius)'
  xl: '0.75rem'
spacing:
  xs: '4px'
  sm: '8px'
  md: '16px'
  lg: '24px'
  xl: '32px'
components:
  button-primary:
    backgroundColor: '{colors.primary}'
    textColor: '{colors.primary-foreground}'
    rounded: '{rounded.md}'
    height: '40px'
    padding: '8px 16px'
  card-surface:
    backgroundColor: '{colors.card}'
    textColor: '{colors.card-foreground}'
    rounded: '{rounded.xl}'
    padding: '24px'
  input-field:
    backgroundColor: '{colors.background}'
    textColor: '{colors.foreground}'
    rounded: '{rounded.md}'
    height: '40px'
    padding: '8px 12px'
---

# Design System: UAQA Portal

## Overview

**Creative North Star: "The Institutional Ledger"**

The Unified Archipelagic Quality Assurance (UAQA) Portal is an enterprise academic governance and ISO 21001:2018 / CHED compliance platform for Romblon State University. Its visual system favors clarity, crisp borders, restrained authority, and zero decorative gimmickry so coordinators, auditors, and university executives can scan dense evidence matrices, plans, and forms without visual fatigue.

**Key Characteristics:**

- Airy neutral canvas (`#F8FAFC` light / deep slate dark) paired with anchored dark-gray sidebar navigation (`--sidebar-background`).
- University Green (`--primary`) reserved for primary actions, active states, and carets/selection; RSU Gold (`--accent`) used selectively for institutional milestones and focus cues.
- Purposeful 5-font typographic system dividing general chrome, modals/public pages, ledgers/forms, accessibility mode, and monospace identifiers.
- Crisp bordered buttons and tabs (`border-border` / tactile active press) instead of borderless pills or decorative gradients.

## Colors

Restrained institutional palette anchored in Romblon State University Green, Gold, and high-contrast Slate neutrals across light, dark, high-contrast, and user-selectable theme palettes (`.theme-blue`, `.theme-green`, `.theme-maroon`, `.theme-gold`).

### Primary

- **RSU Institutional Green** (`hsl(142 72% 29%)` / `--primary`): Primary CTAs, active workflow links, focus carets, text selection tint, and verified compliance actions.

### Secondary

- **RSU University Gold** (`hsl(45 93% 47%)` / `--accent`): Institutional seals, wizard active emphasis, and compliance distinction highlights.

### Neutral

- **Canvas** (`hsl(210 40% 98%)` dark: `hsl(222 47% 11%)` / `--background`): Page backdrop for floating bordered cards.
- **Surface Card** (`hsl(0 0% 100%)` dark: `hsl(222 47% 11%)` / `--card`): Content containers and ledgers.
- **Dark Charcoal Sidebar** (`hsl(220 13% 16%)` dark: `hsl(220 13% 14%)` / `--sidebar-background`): Anchored navigation chrome with high-contrast text (`--sidebar-foreground`).
- **Hairline Border** (`hsl(240 6% 90%)` dark: `hsl(217 33% 17%)` / `--border`): Default card, button, tab, and table grid rules.

### Color Rules

- **The No-AI-Violet Rule.** Avoid generic `indigo-*`, `purple-*`, or `violet-*` headings and gradients in dashboards and printouts; route KPI callouts and section banners through `--primary`, semantic emerald/amber/destructive status tokens, or neutral slate contrast.
- **Institutional Chart Palette (`--chart-1..5`).** Visualizations use five restrained institutional hues: RSU Forest Green (`142 72% 29%`), Deep Slate Blue (`215 45% 42%`), Warm Ochre (`42 84% 45%`), Muted Teal (`174 52% 36%`), and Muted Brick (`354 65% 48%`) with flat fills (no glossy 3D gradients, SVG drop-shadow filters, or dark floating pill badges).

## Typography

**Display Font:** `Plus Jakarta Sans` (`--font-display`, fallback `-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`)
**Body / Chrome Font:** `Inter` (`--font-sans`, fallback `-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`)
**Data / Form Font:** `IBM Plex Sans` (`--font-data`, fallback `-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`)
**Accessibility Font:** `Atkinson Hyperlegible Next` (`--font-atkinson`, applied globally on `<html>` when `.accessibility-dyslexic-font` is active)
**Code / Reference Font:** `JetBrains Mono` (`--font-mono`, fallback `ui-monospace, monospace`)

**Character:** Compact UI labels and navigation rely on `Inter`; cards, modals, drawers, and public/kiosk pages step up to `Plus Jakarta Sans`; ledgers, matrices, inputs, and printed ISO forms use `IBM Plex Sans` with `tabular-nums` so figures (`1`/`l`/`I`, `0`/`O`) never blur or jitter.

### Hierarchy

- **Display** (`700`, `1.5rem–2.25rem`, `line-height: 1.3`, `text-wrap: balance`): Page headers, modal titles, and hero headings.
- **Headline / Card Title** (`600`, `1.125rem`, `line-height: 1.3`): Card headers, drawer titles, and section headings.
- **Body** (`400`, `0.875rem`, `line-height: 1.55`, `text-wrap: pretty`): Standard interface copy, descriptions, and guidance text.
- **Data / Table** (`400–600`, `0.875rem`, `font-variant-numeric: tabular-nums`): Tables, matrices, financial budgets, and form controls.
- **Mono Reference** (`500`, `0.75rem`, `tabular-nums`): Form control codes (`QAO-01-025`), IDs, timestamps, and JSON/audit payloads.

## Layout

- **Shell:** Persistent collapsible left sidebar (`SidebarProvider` / `Sidebar`) paired with a sticky translucent top header (`institutional-header`, `h-16`, crisp bottom hairline border) and scrollable main workspace (`p-4 lg:px-8`).
- **Print Support:** Printable ISO forms and audit syntheses use `.no-print` hiding, `@page` margin rules, explicit `'IBM Plex Sans'` body stacks, and pure white `#fff` print surfaces.
- **Error & Fallback Paths:** Custom branded `src/app/not-found.tsx` links directly back to `/` and `/dashboard`.

## Elevation & Depth

- Restrained surface hierarchy using 1px `--border` definitions plus soft `shadow-sm` on interactive buttons and cards (`--card` over `--background`).
- Avoid neon halos, glass blur clutter, or zero-blur neobrutalist block shadows outside explicit chart/banner focus states.

## Shapes

- **Border Radius:** Base `--radius: 0.625rem` (`10px`) yielding `rounded-xl` (`12px`) cards, `rounded-md` (`8px`) controls/buttons/inputs, and `rounded-sm` subtle chips.
- **No One-Sided Accent Stripes:** Avoid `border-l-4` or vertical `w-1.5` accent bars glued to rounded cards; use full perimeter borders (`border`), subtle background tints, or leading icons instead.

## Components

- **Cards & KPI Ledgers:** Subtle institutional stationery cards (`[data-card="true"]` / `.card-institutional-surface` with crisp `rounded-xl` hairline border, subtle top primary hairline bevel, warm porcelain corner wash, and fine dot texture), with centered informational card copy and scorecards while interactive form/table/chart cards keep structural alignment. Multi-metric card footers use a crisp `CardAnalyticsStrip` key-value ledger strip with `tabular-nums` figures rather than tiny rainbow pill boxes.
- **Charts & Visualizations:** Flat single-tone bars/slices (`--chart-1..5`), `font-data tabular-nums` axis labels, subtle horizontal gridlines (`strokeOpacity: 0.22`), crisp bordered `ChartTooltipContent`, and direct tabular value labels rather than `(3D)` shadows or boilerplate interpretation blocks.
- **Buttons & Tabs:** Tactile 1px bordered controls (`shadow-sm`), subtle `active:translate-y-[0.5px]` feedback, visible `focus-visible:ring-2` outlines, and restrained `150–250ms` transitions.
- **Dialogs, AlertDialogs & Sheets:** Centered or fullscreen portals rendered with `font-display`, explicit close/cancel controls, and accessible titles/descriptions.
- **Forms & Tables:** `Input`, `Textarea`, `Select`, and `Table` primitives standardized on `font-data` (`IBM Plex Sans`) with `--primary` text insertion carets.
- **Motion:** Functional state indicators only (`animate-pulse` during live AI synthesis or waiting states); avoid `animate-bounce` on icons/badges and respect `@media (prefers-reduced-motion: reduce)` and `.accessibility-reduced-motion`.

## Do's and Don'ts

- **Do:** Keep `accessibility-high-contrast`, `accessibility-dyslexic-font`, and `accessibility-reduced-motion` synced to `document.documentElement` so portals and modals inherit user accessibility preferences.
- **Do:** Use tabular numerals (`tabular-nums`) and `IBM Plex Sans` across financial figures, timestamps, monitoring grids, and official print templates.
- **Don't:** Add `animate-bounce` to static success checkmarks, icons, or status badges.
- **Don't:** Introduce arbitrary `indigo-*` / `purple-*` / `violet-*` headings or gradients when `--primary` or neutral slate tokens fit.
