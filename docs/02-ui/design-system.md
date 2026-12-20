# Design system

The feeling: a dark studio console. Obsidian surfaces, glass panels that
float over a slowly moving stage, and light that means something. Premium
through depth, light and motion, never through decoration.

The design was proven in a prototype before the event.
The rules below are fixed. The values after them are where to start: they
may be tuned, as long as every rule still holds and contrast is measured
again.

## Rules

1. **Every effect carries information.** Glass, glow, colour and motion are
   used only as the table "Effects" says. An effect that is not in the table
   is not built. "Clean" does not mean flat; it means nothing is there
   without a reason.
2. **Colour means Division.** Outside photographic content the only hues on screen are the Division
   colours, and they appear only on data: a Talent's dot, sphere or portrait rim, a
   Globe marker, the light of the selection. Scores, bars, Risks,
   Unknowns, errors and buttons have no hue.
3. **Light follows the selection.** The stage background and the
   glow of the detail panel
   take the Division colour of the first member of the active Opportunity.
   Active means: hovered, else pinned, else the first in the list.
4. **Glass only on what floats:** header, result list, Composer dock,
   popovers and side panels. Inside panels, keep content flat except for
   the desktop card detail navigation that floats above scrolling content.
5. **The answer is the cards.** The Globe (`disc.md`) shows the same answer
   in space. It never shows a fact about an Opportunity that the cards and
   the detail panel do not show, and all selections on the Globe can be
   made from the list or Anchor select with the keyboard.
6. **Nothing overlaps.** No label, pill or sphere covers another.
7. **Contrast at least 4.5:1** for all text, measured on the lightest
   surface it sits on. A Risk is never colour alone: an icon and words.
8. **One font, one type scale, three weights** (below). Nothing in between.
9. **Ambient motion is slow and quiet:** every cycle at least 2 s, low
   contrast, only what the "Effects" table marks as ambient. Everything
   stops under "reduce motion".

## Never

Gradients or glows that mean nothing. Free-form node graphs, force layouts
or a full 3D scene (WebGL scene graph, Three.js). Photos outside the Globe, avatars or
drawings of people. Pie charts, gauges, dials. Sparkle, robot or
magic-wand icons. Emoji. Chat bubbles. Text that types itself. Neon. A hue
on a score, a bar, a Risk, an error or a button. Development status in the
interface (data source, version links).

## Effects

| Effect | Where | What it means |
|--------|-------|---------------|
| Moving mesh background (`Backdrop`) | Behind everything | Its colour is the Division of the active Opportunity (rule 3), changing over 700 ms; neutral graphite on other screens. Its slow drift is ambient |
| Glass | Floating panels (rule 4) | "This floats over the stage" |
| Fading glass | Desktop card detail navigation | Use a solid panel surface behind the controls, continuing the Division glow. Below the buttons, fade the surface into a band of blurred content, then into clear content. Omit the divider and shadow. |
| Glow from one corner | Detail panel | Division of the active Opportunity |
| Score counting up | Landing page only | The example has been replayed |
| Rows entering one after another | Result list | A new answer arrived |
| Sliding highlight | Result list, segmented controls | Which item is active |
| Slight lift, tilt and soft reflection at the pointer | First Opportunity Card | The pointer is over the top result. Limit rotation to four degrees per axis and use the panel spring to follow the pointer and settle on exit. Disable for touch and reduced motion |
| Reveal and fade at base duration | Composer | Examples and recent questions open and close around fixed controls |
| Conversation column widening while the Globe recedes, and back | Ask from 1024 px, layout switch | Whether the conversation or the Globe has the stage |
| Cards travelling between one and two columns | Full-screen conversation | The same answer in another layout; the open detail takes the second column |
| Fast fade and chevron rotation | Anchor preview | Details open or close without moving the Globe title. Skip transitions with reduced motion |
| Progress line and dotted Globe in the send button | Composer and Edit Box | Interpret or Extract is running. A soft sweep repeats every 2.4 s. The Globe turns once every 7.2 s, with smaller, fainter dots at the back. The status fades in and out at base duration. Both indicators stay still with reduced motion |
| Pitch skeleton and progress line | Landing Pitch replay | Use the Card detail loading state, then fade in the whole Pitch and revision controls at base duration. Reserve space so the card stays still. Skip loading and fading with reduced motion |
| Smooth zoom | Globe in search and Edit | Travel through and beyond the catalogue |
| Cards enter in order and Globe markers update | Ask screen | A new answer arrived |
| Route lines drawing in one after another | Card detail | How the members are connected |
| Depth fade, slow rotation, Talent portraits and dotted shell | Globe | Distance to the focal depth, Division and Reach. Portraits stay upright as their positions turn |
| Fast marker fade, base duration for names | Globe | Explore keeps names centred below their markers and fades them in place. Results allow short slides to avoid obstacles and fade before changing sides |
| Orbital lines, branching links and illuminated Project diamonds | Globe | Brand orbit and shared Projects at the focal depth |
| Rims and rank labels at catalogue positions | Globe | A new answer arrived |
| Dashed fan, short leaders and light on the active rank | Globe | Query results and selection |
| The same fan and light for Proposals | Globe on the Edit screen | What the active Proposal touches; after a decision, the decided Proposal with its status |
| Card entering from above, leaving with a fade | Edit screen list | A Proposal arrived; a Proposal was decided |

## Colour tokens

Define them once as theme values; never write a hex value in a component.

| Token | Value | Use |
|-------|-------|-----|
| `stage` | `#070709` | Page background, base of the Backdrop |
| `panel` | `#121215` | Pills on the Globe; base tone under glass |
| `raised` | `#1c1c20` | Inputs, raised buttons, hover, selection |
| `scrim` | `rgb(5 5 7 / .45)` | Under an open side panel |
| `line` | `rgb(255 255 255 / .12)` | All 1 px lines |
| `line-strong` | `rgb(255 255 255 / .15)` | Popover and side panel edges |
| `text` | `#f6f6f5` | Main text (15.7:1 on `raised`) |
| `text-muted` | `#c7c7cb` | Secondary text, labels (10:1 on `raised`) |
| `text-subtle` | `#a2a2ab` | Least important text only (6.7:1 on `raised`) |
| `text-on-light` | `#070709` | Text on the primary button |
| `mark` | `rgb(246 246 245 / .08)` | Changed values (Edit), selected rows |
| `glass` | `rgb(13 13 16 / .86)`, blur 22 px, saturate 140% | List, header, dock |
| `glass-strong` | `rgb(20 20 24 / .94)`, same blur | Popovers, side panels |
| `meter-track` / `meter-fill` | `rgb(255 255 255 / .09)` / `#c7c7cb` | Score and Reason bars |
| `division-1` … `division-6` | `#5694ff`, `#ebb244`, `#ff6242`, `#45c58f`, `#c08bff`, `#ff7eb6` | Division colours |

Division colours are given in the order of `divisions` from `/api/meta`.
Each is at least 5.7:1 on `raised` and clearly distinct from the others. A
seventh Division and later ones use `text-subtle`. No Division colour is
written against a Division name in code.

Glass also has a 1 px inner highlight on top (`rgb(255 255 255 / .07)`)
and a soft float shadow (`0 28px 64px -28px rgb(0 0 0 / .75)`). The colour
of a glow is the Division colour at about 20 % over `glass-strong`.

## Type

One font, weights 400, 500 and 600, loaded with `next/font/local` from
`src/app/fonts/`. The files are downloaded during the event. Starting
choice: Switzer (Fontshare, free licence). Another neutral sans with these
three weights may replace it, if the type scale and rule 7 still hold.

| Token | Size / line height | Use |
|-------|--------------------|-----|
| Globe caption | 11 / 16 | Tracked technical labels |
| Globe display | 44–72 / 1 | Greeting on desktop |
| `xs` | 13 / 18 | Labels, Source lines, secondary lines in cards |
| `base` | 15 / 22 | Body |
| `md` | 17 / 24 | Composer and Edit Box text, card names |
| `lg` | 20 / 26 | Section and panel titles |
| `xl` | 28 / 32 | Page titles, the answer line |
| `2xl` | 44 / 44 | Titles and the score on the landing page |

On the public landing page only, enlarge the same steps for reading at a
distance. Use 14 / 19, 16 / 23, 18 / 25, 22 / 28, 30 / 34 and 48 / 49
from `xs` through `2xl`, with 12 px Globe captions and a 48–70 px display.
Keep the app scale unchanged.

Sizes from `md` up have slightly negative letter spacing (−0.01 to
−0.03 em). Numbers (scores, ranks, Reach) use tabular figures. 600 only for
names, scores and titles. Small technical section labels may use tracked uppercase. Otherwise no capitals-only text, no underlines except links
on hover.

## Text of an answer

A catalogue title is a record. It can hold the series, the episode, the
cast, the stage and the date ("NIBIRU · The Fool · Bordea, Cortea, Alex
Dobrotă și Florin Gheorghe"). Printed as it is, several of them in one
sentence, it makes an answer unreadable. So an answer shows sentences, never
records. One module, `src/i18n/cardText.ts`, writes them for every kind of
answer; a component never joins titles, names or Roles by itself.

1. **One line, one fact.** A line names at most one Project and is at most
   110 characters long. What else supports the same fact is a count, "+{n}".
2. **Short Project names.** Outside the detail a Project has its short name,
   at most 40 characters (`src/i18n/titles.ts`): a song without its artists
   ("Bad Girls"), an episode as its series and number ("A fost o Glumă,
   Ep. 60"), a show as its programme and stage ("NIBIRU, The Fool"). Cast,
   theme and day are left out. Only a name that is still too long ends in
   "…", after a whole word. A list whose entries are Projects shows what was
   left out on its own quiet line.
3. **Nothing twice.** A card does not repeat a name, a Project or a warning
   it already shows. A sentence about every card is written once, above the
   list.
4. **Lists of values.** The first one or two, then "+{n}". A single
   condition is written out on its chip when it fits in 40 characters;
   otherwise the chip has a count and the parts are in "Filters".
5. **"·" separates short labels** on a label line (count, type, date). It is
   never inside a sentence or a Project name.
6. **The detail keeps everything:** full titles, every Project behind a
   "+{n}", Roles, dates and Sources.

A unit test applies the limits to the answers of the whole Dataset, in both
languages.

## Space, shape, motion

- Spacing steps: 4, 8, 12, 16, 24, 32, 48, 64 px. Nothing in between.
- Radius: 10 px panels and cards, 6 px inputs, buttons and pills, full for
  chips. The Ask Composer has a 20 px radius and a circular send button.
- Focus: 1.5 px `text-muted` outline, 2 px offset, on every interactive
  element.
- Motion values (seconds): fast .16 (hover, fades), base .24 (bars,
  panels, rows), path .6, count .6, stagger between rows .04. Ease-out
  `cubic-bezier(.22, 1, .36, 1)`. Panels and sliding highlights use one
  spring (stiffness 260, damping 32, mass .9).
- Switching the Ask layout is one movement on the panel spring. One progress
  value drives the column's edges and surface and the Globe's position, size
  and mask. The Globe's title and controls fade with it. Switching again
  midway continues from the current position. Cards stay mounted and keep
  their width: they travel between one and two columns on the same spring,
  while the first visible item keeps its place on screen. Opening the detail
  beside the list moves them the same way. With reduced motion the switch is
  immediate.
- Ambient cycles: Backdrop speed .18.
- On screens with a Globe, keep the same motion and reduce the resolution
  of the background mesh if repeated missed frames put 60 FPS out of reach.
  Leave the Globe canvas, portraits and text at their usual resolution.
- Backdrop starting values (not fixed, tune freely): `MeshGradient` with
  four colours, each `stage` mixed with the active Division colour at
  3 %, 42 %, 16 % and 7 %; distortion .85, swirl .35, grain overlay .12,
  offset x .25, scale 1.1. Over it, a vignette: transparent in the middle,
  `stage` at .55 at 70 % and .9 at the edge, centred at 62 % / 50 %.
- "Reduce motion": no Backdrop movement, no ambient motion, no counting,
  no path drawing; positions change at once.

## Layout

- **Ask from 1024 px:** header on top (56 px). A glass conversation panel
  on the left holds the current answer and the Composer at its foot.
  The conversation scrolls independently. The Globe occupies the remaining
  stage from entry through results.
- **Full-screen conversation, from 1024 px:** for reading and comparing a
  whole answer. A button in the conversation header switches to a centred
  surface, twice as wide as the panel beside the Globe, on `stage` at 92 %
  without blur. All results are shown, in two columns. The detail opens in the place of the second
  column, beside the list. Sentences keep the width of one column. The Globe
  fills the stage behind it. The choice is remembered.
- **The card detail** covers the result list in the left panel from 1024 px,
  and stands beside it in the full-screen conversation
  (`screens/card-detail.md`).
- **Side panels** ("Filters"; the card detail below 1024 px) slide in from the right
  over a `scrim`, at most 576 px wide.
- **768 to 1023 px:** one column with header, conversation and Composer. Toggle the Globe separately. The
  Backdrop stays.
- **Below 768 px:** as above with 16 px side padding; side panels cover the
  screen.
- **Edit screen:** from 1024 px the stage of the Ask screen, with the
  Proposals in the left panel and the Globe on the stage
  (`screens/edit.md`); below, one column in a glass panel.
- **Pages:** one column, at most 1120 px, centred, on the Backdrop; their
  content sits in glass panels.
- The Ask screen takes the typing habit of a chat and nothing else from
  it: no bubbles, no avatars. Earlier answers stay above the current one
  (`screens/ask.md`). The answer is cards.
- Touch targets at least 44 px high.

## Components (one file each, in `src/components/`)

| Component | Notes |
|-----------|-------|
| Backdrop | Moving mesh background (`@paper-design/shaders-react`, `MeshGradient`); colours read from the tokens, mixed with the active Division colour |
| Header | Glass. On the left, the logo and product name form one link to the landing page (`/`) on Ask and Edit. Keep the link accessible by product name when only the logo is visible. Ask and Edit navigation follows, with the pending count on Edit. Centre, on the Ask screen: Anchor select, Explore and Result Type control, "Filters" button with a count. Right: AI Switch, language selector |
| Button | `primary` (`text` fill, `text-on-light` text), `secondary` (`line` border), `ghost` (text only). A destructive action is `secondary` with an icon and a clear verb |
| TextInput | Label above, 44 px high, `raised` |
| Select | Searchable popover version for Talents and for the Anchor (grouped by kind) |
| DateRange | Two native date inputs |
| Switch | For booleans and the AI Switch |
| Model Provider | In the Ask and Edit Header, Local is the default. Selecting LLM opens a centred strong glass dialog over a scrim. Explain that an external provider processes requests and relevant data using the team's API key. Every request costs money. Focus a masked password field with a show/hide button inside its right edge. Mask it again on submission and each time the dialog opens. Enter confirms, Escape and Cancel dismiss. Show errors inline and keep Local selected until the server confirms access. Return focus to the control. Selecting Local clears access without a password. |
| SegmentedControl | Two or three options with a sliding highlight; Result Type with group size, goal |
| Composer | See `screens/ask.md`. Docked below the conversation. The field grows with the draft |
| EditBox | See `screens/edit.md` |
| SendIcon | The Composer and Edit Box crossfade the arrow into a dotted Globe in the same space |
| ProgressLine | Both fields show a short, localized status beside the sweep. Announce the status once to screen readers |
| FilterChip | `raised` pill, label + value + remove button. The value is never cut: it is written short ("Text of an answer", 4) and a chip that does not fit folds into "Applied filters" |
| OpportunityCard | See `screens/ask.md` |
| ScoreMark | The score number with a thin `meter` bar below, filled to the score |
| Globe | Canvas projection, labels, catalogue key and camera controls in `disc.md` |
| AnchorPreview | A stable summary of key facts beside the title with a chevron. Open a strong glass popover on the stage or a flat inline section below the answer line on smaller screens. See `screens/ask.md`. |
| Panel | Side panel / full-screen sheet with close button, closes on Escape |
| Tabs | Underline style |
| Badge | Small label: status, AI label, Talent type, External, Fits |
| Notice | Inline block, no hue, an icon per kind: `risk` (triangle), `unknown` (question mark), `error` (circle with !), `info` (i) |
| Skeleton | `raised` placeholder while loading, circular on the Globe |
| EmptyState | One sentence and at most one button |
| Toast | Glass, bottom centre, 4 s, for "Proposal sent", "Approved", "Rejected" |

## Done means

1. No hex colour, font name or pixel size outside the theme definition.
2. Every text and background pair used meets rule 7; the values are
   measured, not guessed.
3. Every screen is usable at 375 px and at 1440 px width with no
   horizontal scroll; the Ask screen also at 1024 px with the Globe.
4. Every control is reachable and usable with the keyboard alone.
5. With "reduce motion" on, nothing moves except what the user moves.
6. Nothing from the "Never" list appears anywhere, and every effect on
   screen is in the "Effects" table.
