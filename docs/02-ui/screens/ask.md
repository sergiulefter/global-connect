# Screen: Ask

Route `/`. Features: F1, F2, F3, F4, F9.

The screen is part chat, part search page. The user types as in a chat; the
answer is never a paragraph of text. It is Filter Chips and cards, with the
Disc beside them showing the same answer in space.

## Layout

Regions and widths are in `design-system.md`, "Layout".

1. **Header.** On this screen its centre holds the Anchor select (one
   searchable select, grouped by People, Projects, Brands, Genres,
   Audiences, with a button that clears it), the Result Type control
   (People / Group of 2 / Group of 3) and a "Filters" button with the number
   of filters that have a value.
2. **Result list** (left panel).
   - **Answer line** in `xl`. One sentence built from a template, not by
     the AI: "{n} people for {anchor}" or "{n} groups", then "Data version
     {n}". When `hidden` has a count above 0, a second muted line: "{n}
     people not shown: {reasons}".
   - **Filter Chips.** One chip for every field that differs from its
     default. Removing a chip resets that field. "Clear all" appears with 2
     or more. The chips sit on one compact row and never wrap: the chips that
     do not fit are folded, from the last, into one "+{n}" chip that names
     them on hover and opens the "Filters" panel; "Clear all" stays at the
     end of the row.
   - **Opportunity Cards**, ranked: the first card, then rows 2 to 10.
3. **Stage** (right): the Disc (`../disc.md`), with its key and the active
   Opportunity at top left.
4. **Composer dock** (bottom of the stage, glass). The Composer, then on
   one line: goal (SegmentedControl) and, for `groups` only, different
   Divisions (Switch).
   - Hidden Composer when the AI Switch is off; goal and Divisions stay.
   - Open (on focus or typing): grows to three lines and shows, above the
     field, up to three example questions and the last three questions
     asked (from `localStorage`). Choosing one fills the field.
   - Submit with Enter or the button. Shift+Enter adds a line. Empty text
     does nothing. After submit it closes and keeps the question text.
5. **"Filters" side panel:** every other Query field (period, collaboration,
   Talent types, Persona filters and the rest of `query-spec.md`), with
   "Reset" and "Apply".

Below 1024 px there is no Disc and the order is: Header (the Anchor select,
Result Type and "Filters" move to one row under it), Composer, goal and
Divisions, answer line, Filter Chips, cards.

## Opportunity Card (in the list)

Every card answers three questions, always in this order, so the eye
learns where to look and the card can be read aloud as a recommendation:
**who**, **why this one**, **what to check**. Points per Reason ("17 / 25")
appear only in the detail panel.

1. **Who.** One unit per member, in this order: a dot in its Division
   colour (so members map immediately to sectors on the Disc), the name in
   `md` (`base` on rows), its Talent type in `xs` muted, and the External
   badge for an External Talent. A unit never breaks inside; when the units
   do not fit on one line, a whole unit moves to the next line. There is no
   separator between units, no second line of types and no name shown
   twice. Then, on its own line, the total Reach (with its Trend for one
   member) and the estimated Fee: "~ {sum}" when every Fee is known,
   "≥ {sum}" when only some are (the sum of the known Fees is a lower
   bound), "Fee unknown" when none is.
2. **Why this one** (rows 2 to 10). "Edge" and the sentence of the Reason
   on which this Opportunity is furthest above the rest of the list:
   the largest (points − median of that Reason over the list) / maxPoints,
   among applicable Reasons; ties go to the larger share of maxPoints, then
   to the table order of `engine.md`. When no Reason is above the median:
   "Strength" and the strongest Reason (`engine.md`).
   The strongest Reason alone is not used: it is almost always Audience,
   so every row said the same thing.
3. **What to check.** The first Risk as a sentence, then "+{n}" for the
   others; the number of Unknowns with its icon. On rows: one line, cut
   with "…", the full text on hover.

**The first card** is larger (`glass-strong`, a glow in its Division
colour, the score in `2xl`) and replaces "Edge" with **"Why first"**: a
comparison with the second card on the applicable Reasons.
- At most two Reasons where the first has more points and one where it
  has fewer, ordered by the difference as a share of maxPoints.
- The second is named when it is one Talent, and "no. 2" when it is a
  group.
- When both have the same points on every Reason: "Equal with {name} on
  every part: their order does not matter." (The Engine breaks such ties
  by id only.)
- Up to two Risks, two lines each.
- With the AI Switch on, a "Pitch" button opens the detail panel at the
  Pitch.

These comparisons are pure functions over the answer received, with
tests. Nothing is stored and nothing is scored again.

A row is one button: hover makes its Opportunity active (light, Disc),
click pins it, and "Open detail" (or double-click, or Enter on a pinned row)
opens the detail panel. A sliding highlight marks the active row.

## Behaviour

| Event | Result |
|-------|--------|
| Page opens | Load `/api/meta`; restore the last Query from `localStorage`; run it. If the address has `anchorType` and `anchorId`, use a default Query with that Anchor instead |
| Any filter changes | Run the Query after 150 ms of no change; no AI call |
| The Anchor changes by hand | Result Type and goal return to their defaults for that Anchor (`query-spec.md` rule 9) |
| Question submitted | Progress line in the dock; on success replace the whole Query with the result, then run it; on `unknown_name` show a Notice naming the name |
| AI error | Notice with `errors.{code}`; filters and results stay usable |
| New answer | Rows enter one after another, the first score counts up, the Disc updates (`../disc.md`) |
| Returning to this screen | If the Data Version changed, run the Query again |

Each question is a fresh search. There are no chat bubbles and no list of
earlier answers on the page.

## States

- Loading results: the previous answer at lower opacity; with none, three
  Skeleton cards.
- No results: EmptyState "No opportunity matches these filters" and a
  "Clear filters" button. The Disc shows only the catalogue.
- Warning `anchor_unavailable`: Notice above the empty list.
- First visit, no Query, from 1024 px: no result list. The Composer sits
  large in the middle of the stage, over the Disc, with the greeting line
  above it and the example questions open below it, focused; the Disc
  fills the whole width and shows only the catalogue. When the first
  answer arrives it is one transition: the Composer moves to its dock, the
  Disc moves right to make room, the list enters from the left, the
  spheres fly in from the centre and the Disc turns to the first card's
  sector. Below 1024 px: one greeting line above the Composer, focused.
  With the AI Switch off: the default Query results (no Anchor, pairs).

## Done means

1. Demo steps 0, 1, 3, 5 and 6 can be done on this screen.
2. Every Query field can be set and cleared by hand.
3. Each of the five Anchor kinds can be chosen in the Anchor select.
4. With the AI Switch off there is no Composer and no request to
   `/api/ai/*`.
5. No text written by the model appears on this screen.
6. Rows 2 to 10 do not all show the same "Edge" sentence on the demo
   questions, and the first card names what puts it ahead of the second.
7. At 375 px width nothing overflows and the filters are usable; at 1024
   px the Disc is shown.
