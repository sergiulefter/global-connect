# Design system

The feeling: a quiet, well-set printed page. Calm, clean, simple. Content
first, a lot of empty space, one accent colour, almost no decoration.

## Never

Gradients. Glows. Coloured shadows. Sparkle, robot or magic-wand icons.
Emoji. Chat bubbles. Text that types itself. Purple or neon. Graph, node or
network drawings. Gauges or dials. More than one accent colour. Dark theme.

## Colour tokens

| Token          | Value     | Use |
|----------------|-----------|-----|
| `bg`           | `#FAFAF7` | Page background |
| `surface`      | `#FFFFFF` | Cards, panels, inputs |
| `border`       | `#E7E5DF` | All lines |
| `text`         | `#1C1B19` | Main text |
| `text-muted`   | `#6B6862` | Secondary text, labels |
| `accent`       | `#2F5D50` | Primary button, links, active states, score bar |
| `accent-soft`  | `#E8EFEC` | Filter Chip background, selected rows |
| `risk`         | `#9A5B13` | Risk text |
| `risk-soft`    | `#FBF3E4` | Risk background |
| `unknown`      | `#5B6470` | Unknown text |
| `unknown-soft` | `#F0F2F4` | Unknown background |
| `danger`       | `#A23B3B` | Reject, remove, errors |

Define them once as theme colours; never write a hex value in a component.

## Type

Headings: Newsreader, weight 500. Everything else: Inter, weights 400 and
500 only.

| Token  | Size / line height | Use |
|--------|--------------------|-----|
| `xs`   | 13 / 18 | Labels, Source lines |
| `base` | 15 / 22 | Body |
| `md`   | 17 / 26 | Composer and Edit Box text, card names |
| `lg`   | 22 / 28 | Section and panel titles (Newsreader) |
| `xl`   | 30 / 36 | Page titles, score number (Newsreader) |

No bold body text, no capitals-only text, no underlines except links on
hover.

## Space, shape, motion

- Spacing steps: 4, 8, 12, 16, 24, 32, 48, 64 px. Nothing in between.
- Radius: 12 px cards and panels, 8 px inputs and buttons, full for chips.
- Borders: 1 px `border`. Shadow only on the detail panel:
  `0 1px 2px rgba(0,0,0,0.04)`.
- Motion: opacity and position only, 150 ms ease-out. Honour "reduce
  motion".
- Content width: at most 1120 px, centred. Results column at most 720 px.
- Focus: 2 px `accent` outline, 2 px offset, on every interactive element.

## Layout

- From 768 px up: header on top; Composer, chips, filters and results in
  one column; the detail panel slides in from the right, 480 px wide.
- The Ask screen takes the typing habit of a chat and nothing else from
  it: no bubbles, no avatars, no scrolling conversation. The answer is
  cards.
- Below 768 px: single column, 16 px side padding; the detail panel covers
  the screen; "More filters" opens as a full-screen sheet.
- Touch targets at least 44 px high.

## Components (one file each, in `src/components/`)

| Component        | Notes |
|------------------|-------|
| Header           | Product name left; nav (Ask, Edit with pending count); right: AI Switch, language selector |
| Button           | `primary` (accent fill), `secondary` (border), `ghost` (text), `danger` |
| TextInput        | Label above, 44 px high |
| Select           | Native select, styled; searchable version for Talents and for the Anchor (grouped by kind) |
| DateRange        | Two native date inputs |
| Switch           | For booleans and the AI Switch |
| SegmentedControl | Two or three options; used for Result Type, goal, groupSize |
| Composer         | See `screens/ask.md`. A plain text field that grows; no bubbles, no avatar |
| EditBox          | See `screens/edit.md` |
| FilterChip       | `accent-soft` pill, label + value + remove button |
| OpportunityCard  | See `screens/ask.md` |
| ScoreMark        | The score number in `xl` with a 4 px bar below, filled to score % |
| Panel            | Side panel / full-screen sheet with close button, closes on Escape |
| Tabs             | Underline style |
| Badge            | Small label: status, AI label, Talent type, External, Fits |
| Notice           | Inline message block: `risk`, `unknown`, `error`, `info` |
| Skeleton         | Grey block placeholder while loading |
| EmptyState       | One sentence and at most one button |
| Toast            | Bottom centre, 4 s, for "Proposal sent", "Approved", "Rejected" |

## Done means

1. No hex colour, font name or pixel spacing outside the theme definition.
2. Every screen is usable at 375 px and at 1440 px width with no horizontal
   scroll.
3. Every control is reachable and usable with the keyboard alone.
4. Nothing from the "Never" list appears anywhere.
