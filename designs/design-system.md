---
name: "Xe Ghép VAT — Design System"
description: "Simple, modern, airy light-mode design system with a plum-red accent palette and Be Vietnam Pro typography for concert shared-ride booking."
---

## Overview

**Xe Ghép VAT** is a calm, trustworthy, and modern shared-ride booking web application for concertgoers traveling between Hanoi and concert venues. The interface prioritizes generous white space, crisp 1px borders, and clear typographic hierarchy so users can book seats, transfer via VietQR, and check in outdoors in bright sunlight without visual clutter.

- **Style:** Minimalist, airy, light-mode only. No dark mode, no gradients, no neon, and no heavy illustrations.
- **Personality:** Warm, reliable, straightforward, and easy to scan on the move.

## Colors

White `#FFFFFF` dominates every page and card surface. Plum red `#BE123C` is used strictly as an accent for primary actions, prices, active navigation, selected states, and key numbers. Semantic green and amber are reserved exclusively for status indicators.

```yaml
colors:
  primary: "#BE123C"
  on-primary: "#FFFFFF"
  primary-hover: "#9F1239"
  primary-container: "#FFF1F2"
  on-primary-container: "#9F1239"
  rose-border: "#FECDD3"
  surface: "#FFFFFF"
  on-surface: "#18181B"
  on-surface-variant: "#6E6E77"
  placeholder: "#A1A1AA"
  surface-container: "#F4F4F5"
  outline: "#E4E4E7"
  outline-variant: "#F4F4F5"
  success: "#16A34A"
  on-success: "#272727"
  success-soft: "#F0FDF4"
  on-success-soft: "#15803D"
  warning: "#D97706"
  on-warning: "#2A2A2A"
  warning-soft: "#FFFBEB"
  on-warning-soft: "#B45309"
```

## Typography

**Be Vietnam Pro** is used across all headings, body copy, and tabular figures for crisp Vietnamese diacritics and high legibility on mobile screens outdoors. Prices, seat counts, and timestamps use `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Be Vietnam Pro"
    fontSize: 48px
    fontWeight: 700
    lineHeight: 56px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Be Vietnam Pro"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 40px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Be Vietnam Pro"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
  headline-md:
    fontFamily: "Be Vietnam Pro"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
  headline-sm:
    fontFamily: "Be Vietnam Pro"
    fontSize: 17px
    fontWeight: 600
    lineHeight: 24px
  body-lg:
    fontFamily: "Be Vietnam Pro"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
  body-md:
    fontFamily: "Be Vietnam Pro"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
  body-sm:
    fontFamily: "Be Vietnam Pro"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
  label-lg:
    fontFamily: "Be Vietnam Pro"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
  label-md:
    fontFamily: "Be Vietnam Pro"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
  label-sm:
    fontFamily: "Be Vietnam Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
```

## Layout & Spacing

Built on a strict **8px grid** (with a 4px half-step for micro-adjustments). Mobile layouts (`390px`) use a single column with `16px` horizontal padding and minimum `48px` tap targets. Desktop layouts (`1440px`) center content in a `1200px` max-width container with `24px` gutters.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 16px
```

## Elevation & Depth

Hierarchy relies on crisp `1px` borders (`#F4F4F5` hairline dividers, `#E4E4E7` input and card borders) and very soft ambient shadows (`0 1px 2px rgba(0,0,0,0.04), 0 4px 16px rgba(0,0,0,0.04)`). Interactive cards lift `2px` on desktop hover.

## Shapes

Cards and highlight blocks use `16px` rounded corners, buttons and inputs use `12px`, and status chips/badges are fully rounded pills.

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are crisp and understated—no decorative loops, no layout-shifting animations, and full respect for `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

All interface copy is written in natural, polite Vietnamese.

- **Tone:** Friendly, clear, and reassuring—concise enough to read on a phone outdoors.
- **Formatting:** Prices are formatted with dot thousands separators and `đ` suffix (e.g., `100.000đ`, `400.000đ`). Dates follow `DD/MM` or `DD/MM/YYYY` (e.g., `Thứ 7, 09/01`).
- **Actions:** Verb-first Vietnamese labels (`Đặt xe ngay`, `Tiếp tục`, `Tra cứu vé`, `Điểm danh`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
