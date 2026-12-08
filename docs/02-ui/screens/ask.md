# Screen: Ask

Route `/`. Features: F1, F2, F3, F4, F9.

The screen is part chat, part search page. The user types as in a chat; the
answer is never a paragraph of text. It is Filter Chips and cards.

## Layout, top to bottom

1. **Header.**
2. **Composer** (hidden when the AI Switch is off).
   - Closed: one line, `md` size, with a placeholder.
   - Open (on focus or typing): grows to three lines and shows, below the
     field, up to three example questions and the last three questions
     asked (from `localStorage`). Choosing one fills the field.
   - Submit with Enter or the button. Shift+Enter adds a line. Empty text
     does nothing. After submit it closes and keeps the question text.
   - Before the first question the Composer sits in the middle of the page
     with one line of greeting above it. After the first question it stays
     at the top.
3. **Answer line.** One sentence built from a template, not by the AI:
   "{n} people for {anchor}" or "{n} groups", then "Data version {n}".
   When `hidden` has a count above 0, a second muted line: "{n} people not
   shown: {reasons}".
4. **Filter Chips.** One chip for every field that differs from its
   default. Removing a chip resets that field. "Clear all" appears with 2
   or more.
5. **Filter row.** In this order: Anchor (one searchable select, grouped
   by People, Projects, Brands, Genres, Audiences), Result Type, period
   (DateRange), goal, collaboration; and for `groups` only: group size,
   different Divisions (Switch). Then a "More filters" button with a count
   of hidden filters that have a value; it opens the remaining controls.
6. **Result list.** Opportunity Cards, ranked.

## Opportunity Card (in the list)

- Left: member names in `md`, each followed by Division in `text-muted`
  and, for an External Talent, the External badge. With `groups`, members
  are separated by a thin plus sign.
- Right: ScoreMark.
- Below: the strongest Reason as one sentence.
- Small badges: "Fits: {roles}" when `fitsRoles` is not empty; number of
  Risks (risk colours); number of Unknowns.
- The whole card is one button; it opens the detail panel.

## Behaviour

| Event | Result |
|-------|--------|
| Page opens | Load `/api/meta`; restore the last Query from `localStorage`; run it. If the address has `anchorType` and `anchorId`, use a default Query with that Anchor instead |
| Any filter changes | Run the Query after 150 ms of no change; no AI call |
| The Anchor changes by hand | Result Type and goal return to their defaults for that Anchor (`query-spec.md` rule 9) |
| Question submitted | Progress line under the Composer; on success replace the whole Query with the result, then run it; on `unknown_name` show a Notice naming the name |
| AI error | Notice with `errors.{code}`; filters and results stay usable |
| Returning to this screen | If the Data Version changed, run the Query again |

Each question is a fresh search. There are no chat bubbles and no list of
earlier answers on the page.

## States

- Loading results: three Skeleton cards.
- No results: EmptyState "No opportunity matches these filters" and a
  "Clear filters" button.
- Warning `anchor_unavailable`: Notice above the empty list.
- First visit, no Query: the Composer in the middle and no results. With
  the AI Switch off: the default Query results (no Anchor, pairs).

## Done means

1. Demo steps 0, 1, 3, 5 and 6 can be done on this screen.
2. Every Query field can be set and cleared by hand.
3. Each of the five Anchor kinds can be chosen in the Anchor select.
4. With the AI Switch off there is no Composer and no request to
   `/api/ai/*`.
5. No text written by the model appears on this screen.
6. At 375 px width nothing overflows and the filters are usable.
