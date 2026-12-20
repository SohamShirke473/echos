# Echos Design System (`DESIGN.md`)

> Crafted for **Echos** — a workspace for custom AI bots, multi-bot group channels, per-bot semantic memory, and Composio MCP tool access.
> Synthesizes the editorial clarity of **Devin**, **Gumloop**, **Equals**, **Daylight**, and tactile local-first software with four engineering disciplines: **Emil Kowalski's Design Engineering**, **Apple Fluid Interfaces**, **Transitions.dev**, and **Transitions UI Generation**.

---

## 1. Design Philosophy

1. **Sunlit Editorial Precision (Light-First, True Dark Parity)**
   - Generous whitespace, hairline `1px` borders, crisp ink hierarchy, and quiet neutral surfaces (`#FFFFFF` canvas, `#F6F6F7` recessed stages, `#0D0D0D` ink).
   - Color is **earned, not sprayed**: neutral monochrome chrome lets DiceBear `gaze-3d` bot avatars, connection logos, and subtle atmospheric light washes carry visual warmth.
2. **Unseen Details Compound**
   - Every pressable element responds on pointer-down (`scale(0.97)`).
   - Popovers and dropdowns scale from their trigger (`transform-origin`), never from center. Modals stay centered.
   - Nothing enters from `scale(0)` — always `scale(0.95–0.98)` with opacity.
   - Keyboard-initiated actions (`⌘K` Search, `⌘J` Connections) have **zero open/close animation** so repeated daily use feels instantaneous.
3. **Fluid, Interruptible Motion**
   - UI interactions stay under `300ms` using strong custom `ease-out` curves (`cubic-bezier(0.23, 1, 0.32, 1)`).
   - Never use `ease-in` for UI elements; never use `transition: all`.
   - Exit transitions are faster than enter transitions (e.g., enter `250ms`, exit `150ms`).
   - All hover animations are gated behind `@media (hover: hover) and (pointer: fine)`.
4. **AI Generation as a Signature Moment, Never a Loading Spinner**
   - `transitions-ui-generation` is reserved strictly for hero reveals and "agent at work" showcases — never for routine route transitions or list fetches (which use `transitions-dev` `skeleton-reveal`).

---

## 2. Typography

| Role | Font Family | Weight | Size / Scale | Line-Height | Tracking | Usage |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Editorial Display** | `Newsreader` (`--font-serif`) | 400–500 | `clamp(2.5rem, 5.5vw, 4.5rem)` | `1.04` | `-0.025em` | Hero accents, editorial section headlines, monumental footer wordmark |
| **Product Heading** | `DM Sans` (`--font-sans`) | 500–600 | `clamp(1.75rem, 3vw, 2.75rem)` | `1.12` | `-0.03em` | Page titles, bento headlines, feature split headings |
| **Card / Section Title** | `DM Sans` (`--font-sans`) | 500–600 | `1rem–1.125rem` | `1.3` | `-0.015em` | Bot cards, bento titles, dashboard section headers |
| **Body Copy** | `DM Sans` (`--font-sans`) | 400 | `0.875rem–1rem` | `1.55` | `0` | Descriptions, chat messages, supporting copy |
| **UI Meta / Eyebrow** | `DM Sans` (`--font-sans`) | 500 | `0.75rem` | `1.3` | `+0.02em` | Section labels, step indices (`01`, `02`), sidebar group headers |
| **Technical / Kbd** | `Geist Mono` (`--font-mono`) | 400–500 | `0.75rem–0.8125rem` | `1.4` | `0` | Shortcuts (`⌘K`, `⌘J`), tool call traces, generation overlays, metric counters |

### Typographic Rules
- **Optical Sizing & Tracking**: Large display text always gets negative tracking (`-0.025em` to `-0.03em`) and tight leading (`1.04–1.12`). Body copy stays at `0` tracking.
- **Two-Tone Editorial Headlines** (Devin pattern): Pair primary ink (`text-foreground`) on line 1 with muted ink (`text-muted-foreground`) on line 2 for effortless hierarchy without extra font sizes.
- **Tabular Numbers**: Apply `font-variant-numeric: tabular-nums` on all dashboard stat counters, memory counts, and timestamps.
- **UI Generation Compatibility**: On any headline using `transitions-ui-generation` `variant: "text"`, set `font-optical-sizing: none` so canvas glyph tracing matches rendered glyphs pixel-for-pixel.

---

## 3. Color & Surface System

Built on Echos' existing Tailwind v4 + `oklch` token architecture in `src/app/globals.css`, extended with tactile surface tiers and atmospheric washes.

### Surface Tiers

| Token | Light Mode | Dark Mode | Role |
| :--- | :--- | :--- | :--- |
| `--background` | `oklch(1 0 0)` (`#FFFFFF`) | `oklch(0.145 0 0)` | Page canvas |
| `--surface-subtle` | `oklch(0.975 0 0)` (`#F7F7F7`) | `oklch(0.185 0 0)` | Bento cards, hero stage backdrop, recessed wells |
| `--card` | `oklch(1 0 0)` | `oklch(0.205 0 0)` | Elevated floating UI cards, bot cards, dialogs |
| `--border` | `oklch(0.922 0 0)` | `oklch(1 0 0 / 10%)` | Hairline dividers & card borders |
| `--border-strong` | `oklch(0.86 0 0)` | `oklch(1 0 0 / 18%)` | Hover borders, active keycaps, framed windows |
| `--foreground` | `oklch(0.145 0 0)` | `oklch(0.985 0 0)` | Primary ink |
| `--muted-foreground` | `oklch(0.50 0 0)` | `oklch(0.68 0 0)` | Secondary prose & metadata |

### Accent & Semantic Palette
- **Primary Action**: Solid high-contrast ink pill (`bg-primary text-primary-foreground`), inverted cleanly in dark mode.
- **Interactive Accent**: Subtle cool slate-blue (`oklch(0.55 0.14 250)`) for inline links (`Explore memory >`), active status dots, and subtle focus rings.
- **Atmospheric Washes** (Landing Page only — inspired by Devin Bento, Equals edge accents, Daylight footer):
  - Soft radial/linear washes in muted sky (`#DCEAF7`), warm mist (`#EDE8E1`), and pale lilac (`#EAE6F8`) at low opacity (`0.35–0.55` in light mode; deep slate/indigo `0.18–0.25` in dark mode) strictly *behind* framed product showcases and the footer wordmark.

---

## 4. Materials, Depth & Elevation

Following **Apple Design §12**:
- **Translucent Floating Chrome (Navbar & Sticky Headers)**:
  ```css
  background: color-mix(in oklch, var(--background) 78%, transparent);
  backdrop-filter: blur(20px) saturate(180%);
  border-bottom: 1px solid color-mix(in oklch, var(--border) 70%, transparent);
  ```
  Always include `@media (prefers-reduced-transparency: reduce)` fallback to solid `var(--background)` with `backdrop-filter: none`.
- **Window & Card Elevation**:
  - **Level 0 (Bento Well)**: Flat `--surface-subtle` with `1px solid var(--border)` and `rounded-2xl` (`16px`) or `rounded-3xl` (`24px`).
  - **Level 1 (Interactive Card)**: `--card`, `1px solid var(--border)`, subtle shadow `0 1px 2px rgba(0,0,0,0.04)`, hover elevates border to `--border-strong`.
  - **Level 2 (Floating Showcase Window)**: `--card`, `1px solid color-mix(in oklch, var(--foreground) 8%, transparent)`, layered soft shadow `0 20px 50px -12px rgba(0,0,0,0.12), 0 4px 12px -2px rgba(0,0,0,0.05)`.
  - **Level 3 (Overlapping Popover / Floating Artifact Card)**: Stronger shadow + subtle outer ring to separate cleanly over the parent window without a scrim.

---

## 5. Layout & Spacing Grid

- **Landing Page Container**: `max-w-6xl` (`1152px`) centered, `px-6 sm:px-8`.
- **Section Vertical Rhythm**: `py-20 sm:py-28` (`80px–112px`) with subtle hairline section dividers (`border-t border-border/60`) where appropriate.
- **Dashboard Container**: `max-w-5xl` (`1024px`) centered inside `SidebarInset`, `px-6 py-8 sm:px-10 sm:py-10`, consistent `gap-8` between vertical bands.
- **Border Radii**:
  - Pill CTAs & badges: `rounded-full`
  - Product windows & large stages: `rounded-2xl` / `rounded-3xl`
  - Bot cards & bento tiles: `rounded-2xl`
  - Inner UI chips, avatars, inputs: `rounded-xl` / `rounded-lg`

---

## 6. Motion Token Scale (`transitions-dev` + `emil-design-eng`)

Installed once in `src/styles/motion-tokens.css` (imported by `src/app/globals.css`). Never hardcode ad-hoc durations or `transition: all`.

### Durations
| Token | Value | Usage |
| :--- | :--- | :--- |
| `--duration-stagger` | `40ms` | Per-item stagger offset (30–80ms rule) |
| `--duration-micro` | `80ms` | Tooltip delay, shake segments |
| `--duration-quick` | `150ms` | Press feedback, dropdown/modal close, text swap |
| `--duration-fast` | `250ms` | Dropdown/modal open, sliding tabs, icon swap |
| `--duration-medium` | `350ms` | Panel close, toast close |
| `--duration-slow` | `400ms` | Panel open, skeleton content reveal |
| `--duration-very-slow` | `500ms` | Hero text reveal, emphasis moments |

### Easings
| Token | Value | Usage |
| :--- | :--- | :--- |
| `--ease-out` | `cubic-bezier(0.23, 1, 0.32, 1)` | Primary UI interactions, press feedback, reveals |
| `--ease-smooth-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Modals, dropdowns, sliding tabs, panels |
| `--ease-in-out` | `cubic-bezier(0.77, 0, 0.175, 1)` | On-screen morphs, icon/text crossfades |
| `--ease-bounce` | `cubic-bezier(0.34, 1.36, 0.64, 1)` | Subtle badge/avatar return pop |

### Assigned Transition Recipes
| Surface / Component | Recipe / Technique | Rationale |
| :--- | :--- | :--- |
| All Primary / Secondary Buttons | `39-button-press-and-hover` (`:active scale(0.97)`) | Instant tactile press feedback |
| Hero Workspace Showcase | `transitions-ui-generation` (`variant: "ui"`, `mode: "skeleton"`) | Signature "AI workspace assembling itself" launch moment |
| Hero Display Headline | `18-texts-reveal` (or `transitions-ui-generation` `text` on replay) | Rhythmic, readable entrance without delaying LCP |
| Landing Interactive Agent Tabs & Dashboard Filters | `16-tabs-sliding` | Smooth sliding indicator pill with zero layout shift |
| Landing Live Bot Demo (Thinking & Response) | `28-thinking-states` + `30-streaming-text` | Authentic AI reasoning + soft cross-blur word resolution |
| Workflow Links ("Explore memory >") | `24-learn-more-hover` | Chevron morphs/slides cleanly on hover |
| Multi-Bot Group Avatar Stacks | `11-avatar-group-hover` | Distance-falloff lift on hover, bouncy spring return |
| Dashboard KPI Stat Counters | `36-number-subtle-change` | Quiet vertical cross-fade when counts change |
| Dashboard Loading → Content | `14-skeleton-reveal` | Smooth cross-blur swap from skeleton to real cards |
| Dashboard Toolbar Tooltips | `17-tooltip` (`data-instant` on subsequent hovers) | Initial delay prevents accidental triggers; instant travel across siblings |
| Keyboard Palettes (`⌘K`, `⌘J`) | **No animation** (Emil rule) | Used 100+ times/day; zero latency feels fastest |

---

## 7. Accessibility & Craft Guardrails

- **`prefers-reduced-motion: reduce`**: Strip all `transform`/spring/dot-tracing movement; fall back to `200ms ease` opacity crossfades. Never remove the guards built into `transitions-dev` or `transitions-ui-generation`.
- **`prefers-reduced-transparency: reduce`**: Replace translucent navbar/popover glass with solid `var(--background)` and `backdrop-filter: none`.
- **Touch Safety**: Wrap hover lifts/tilts in `@media (hover: hover) and (pointer: fine)` to prevent sticky hover states on touchscreens.
- **GPU Compositing**: Animate only `transform`, `opacity`, and `clip-path`. Never animate `width`, `height`, `top`, `left`, `margin`, or `padding`.
- **Focus Visibility**: Keyboard-only `:focus-visible` rings (`ring-2 ring-ring ring-offset-2`), instant appearance, never animated.
