---
name: Echos
description: A quiet, personal workspace for LLM-powered assistant bots.
colors:
  background: "oklch(1 0 0)"
  foreground: "oklch(0.145 0 0)"
  primary: "oklch(0.205 0 0)"
  muted: "oklch(0.97 0 0)"
  muted-foreground: "oklch(0.556 0 0)"
  border: "oklch(0.922 0 0)"
  blue-glow: "oklch(0.91 0.055 260 / 0.48)"
  lavender-glow: "oklch(0.93 0.05 280 / 0.42)"
typography:
  heading:
    fontFamily: "Inter, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Inter, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Inter, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.25
rounded:
  control: "9999px"
  avatar-tile: "18px"
  surface: "16px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  assistant-create-button:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    width: "192px"
    height: "40px"
  assistant-avatar-tile:
    backgroundColor: "{colors.background}"
    rounded: "{rounded.avatar-tile}"
    size: "80px"
---

# Design System: Echos

## Overview

**Creative North Star: “The Quietly Alive Desk.”** Echos is a calm place to meet an LLM-powered personal assistant. Bots are distinct companions with their own personality, memory, and face; the interface gives those identities room to lead instead of surrounding them with dashboard chrome. The visual reference sets a bright, open canvas, a small friendly avatar, crisp dark type, and cool blue-lavender light at the far edges. Controls feel compact and soft, not oversized or heavily outlined.

**Key Characteristics:**
- Spacious, centered compositions with a clear focal point.
- Near-white surfaces with restrained cool color at the canvas edges.
- Friendly bot identity paired with precise, low-noise interface controls.

## Colors

The palette stays neutral at the point of focus; cool color is atmospheric and recedes toward the edges.

### Primary
- **Ink:** The primary dark tone carries headings, action labels, and icons.

### Neutral
- **Open Canvas:** The light page and elevated surfaces stay near white.
- **Soft Neutral:** Muted surfaces and secondary copy support the main content without competing.
- **Fine Divider:** Borders are quiet and reserved for separating real interface regions, not outlining every control.

### Named Rules
**The Color-at-the-Edges Rule.** Keep the center behind assistant content clear; place the cool blue and lavender wash at the outer corners, never behind the main copy.

## Typography

**Display Font:** Inter (with sans-serif fallback)  
**Body Font:** Inter (with sans-serif fallback)  
**Label/Mono Font:** Inter for controls; mono is reserved for actual code or technical values.

**Character:** Inter is direct and familiar, keeping attention on the assistant's personality rather than on decorative type. Headings use a firm weight and slightly tight tracking; body copy remains relaxed and easy to scan.

### Hierarchy
- **Headline** (600, 28px, 36px line-height): First-run and page-level headings.
- **Body** (400, 16px mobile / 18px wider screens, 1.5 line-height): Supporting explanation, with a centered measure around 32rem on the empty state.
- **Label** (500, 14px, normal tracking): Compact actions and controls.

### Named Rules
**The One-Scale-Step Rule.** Keep the CTA visually subordinate to the bot heading; do not enlarge button text to make the action feel important.

## Layout

The first-bot empty state occupies the full dashboard viewport and centers one compact vertical group both horizontally and vertically. The avatar, title, description, and action share one center line. Copy stays within a 28rem measure; the action remains a compact 192-by-40px pill. On narrow screens, preserve the same stack, let the description wrap naturally, and keep at least 24px of side padding.

The dashboard canvas has no top application bar. The Echos sign-in/account header remains on the landing route only. The reference's sidebar and bottom composer establish future shell direction, but they are intentionally not part of this empty-state implementation.

## Elevation & Depth

Use a small number of soft, offset shadows to lift the assistant tile and create action. The white canvas itself stays flat. The create button has no visible border at rest; keyboard focus keeps a clear focus ring. The cool edge light is background atmosphere, not a glow around controls.

### Shadow Vocabulary
- **Assistant tile** (`0 18px 40px -24px oklch(0.22 0.04 270 / 0.26)`): A diffuse lift for the bot identity tile.
- **Create action** (`0 -2px 8px -6px oklch(0.22 0.04 270 / 0.14), 0 8px 22px -12px oklch(0.22 0.04 270 / 0.28)`): A faint upper lift sits above the stronger, softer shadow below the pill.

## Shapes

Use generous rounded corners on assistant identity surfaces and true pills for compact actions. The avatar tile uses an 18px radius; action controls use a full pill radius. Keep the empty state itself unboxed—no nested card around the content.

## Components

### Assistant Empty State
- **Composition:** Use the shadcn `Empty` family. Place the bot avatar tile first, followed by one heading, a short explanation, and one create action.
- **Alignment:** Center every element on the same axis. Keep consistent gaps; do not use a separate card shell.
- **Avatar:** The favicon is a temporary stand-in. Replace it with the bot's own face when bot imagery is available.

### Create Button
- **Character:** Quiet, compact, and easy to find without becoming the visual headline.
- **Shape and size:** Pill-shaped, 192px wide and 40px tall in the dashboard empty state.
- **Treatment:** White surface, dark label, plus icon, soft offset shadow, and no visible border at rest. Preserve a visible keyboard-focus ring.

### Navigation
- **Landing:** The existing Echos/account header belongs to the landing route.
- **Dashboard:** Do not render that global header above the centered assistant state.

## Do's and Don'ts

### Do:
- **Do** center the avatar, copy, and create action on one shared vertical axis.
- **Do** use the cool corner wash sparingly, leaving the message area bright and calm.
- **Do** keep assistant faces visually distinct from generic product icons as real bot assets become available.

### Don't:
- **Don't** show the landing header on the dashboard.
- **Don't** use a thick outlined or oversized CTA for the first-bot action.
- **Don't** add the sidebar, conversation list, or composer as part of this empty-state task.
