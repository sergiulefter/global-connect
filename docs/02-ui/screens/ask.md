# Screen: Ask

Route `/app`. Features: F1, F2, F3, F4, F9.

The screen is part chat, part search page. The user types as in a chat; the
answer is never a paragraph of text. It is Filter Chips and cards, with the
Globe beside them showing the same answer in space.

## Layout

Regions and widths are in `design-system.md`, "Layout".

1. **Header.** On this screen its centre holds the Anchor select (one
   searchable select, grouped by People, Projects, Brands, Genres,
   Audiences, with a button that clears it), the Result Type control
   (Explore / People / Group of 2 / Group of 3) and a "Filters" button with the number
   of filters that have a value. From 1024 to 1279 px, show the product
   logo alone to leave room for the selected Anchor.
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
3. **Stage** (right) shows the Globe (`../disc.md`). The title uses the localized Anchor or a group
   template. For a Talent Anchor, show the Globe portrait beside the name
   above the Globe, with the same loading and initials rules as the map.
   For explicit next-season wording in a submitted Project question,
   use the localized next-season template with the resolved Project title.
   When the question names only the part before a colon in the Project
   title, use that short name for the idea and retain the full Anchor in
   the results. Clear this qualifier on a new Anchor. Never generate a title with AI.
   Centre the title and optional portrait together over the Globe's
   connection point. Place the Talent or Project preview in the free
   space on the right. Loading or opening it never shifts the Anchor.
4. **Composer dock** (centred on entry, bottom of the stage while browsing
   or viewing results, glass). In results, the Composer, then on
   one line: goal (SegmentedControl) and, for `groups` only, different
   Divisions (Switch).
   - Hidden Composer when the AI Switch is off; goal and Divisions stay.
   - On focus or typing, reveal up to three example questions and the
     last three questions asked (from `localStorage`). Choosing one fills
     the field. In Explore the field moves to the bottom on first focus.
     The panel opens above it at all widths.
     In results it expands above the controls on desktop and below them
     under 1024 px. Keep the field and controls anchored as it opens
     and closes. The field grows with the draft up to three visible lines.
   - Escape closes the Composer and releases focus without submitting
     or clearing the draft. Focusing the field again reopens it.
   - Submit with Enter or the button. Shift+Enter adds a line. Empty text
     does nothing. After submit it closes and keeps the question text.
   - While Interpret runs, keep the question visible and the controls in
     place. Fade the send arrow into a rotating dotted Globe and disable submission.
     Show a short search status beside an indeterminate progress line,
     above the docked field in Explore. In results it sits above the field on
     desktop and below the controls on smaller screens.
     Announce the status once and clear it on completion or error.
5. **"Filters" side panel:** every other Query field (period, collaboration,
   Talent types, Persona filters and the rest of `query-spec.md`), with
   "Reset" and "Apply".

Below 1024 px results have no Globe. Show the Header with the Anchor select and
"Filters" above the view options, followed by the Composer, goal and
Divisions, answer line, Filter Chips, cards.

## Anchor preview

Keep the same short summary visible whether the preview is closed or
open. For a Talent show type, Division and Reach. For a Project show
type, status and dates. Below 1024 px put the preview beneath the
answer line and expand it inline. Omit unknown details.

On desktop, hovering over the preview reveals a card beneath it. Keep
the card open as the pointer enters it. Click, tap, Enter or Space keeps
it open until another activation, Escape, the close button, focus leaving
the preview or a click outside. Show the full name, stored bio or
description when present, Genres, Platforms and last update. Keep
Dataset text in its original language and avoid repeating the summary.

Use the existing Talent and Project GET routes. Load separately from
the results, once per displayed Anchor and Data Version. Discard stale
responses, close on Anchor change and offer a retry on failure. Opening
the card never changes a Query, camera position or Opportunity selection.

## Opportunity Card (in the list)

Every card answers three questions, always in this order, so the eye
learns where to look and the card can be read aloud as a recommendation:
**who**, **why this one**, **what to check**. Points per Reason ("17 / 25")
appear only in the detail panel.

1. **Who.** One unit per member, in this order: a dot in its Division
   colour (the same as the portrait rim on the Globe), the name in
   `md` (`base` on rows), its Talent type in `xs` muted, and the External
   badge for an External Talent. A unit never breaks inside; when the units
   do not fit on one line, a whole unit moves to the next line. There is no
   separator between units, no second line of types and no name shown
   twice. Then, on its own line, the total Reach (with its Trend for one
   member) and the estimated Fee: "~ {sum}" when every Fee is known,
   "≥ {sum}" when only some are (the sum of the known Fees is a lower
   bound), "Fee unknown" when none is. Then the Fits Roles: "Fits as
   {roles}". For a group with a Project Anchor whose members do not fit
   the same Roles, the line names who fits: "Fits as {roles}: {names}",
   once per different list of Roles; a member who can play none is not
   named.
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
- Details opens the panel at the top. With the AI Switch on, the Pitch
  stays inside that panel. The first card has no separate Pitch button.
- On mouse hover, the first card tilts gently towards the pointer and
  returns to rest on exit. Keep the list layout and hover area fixed.
  Touch and reduced motion skip this effect. Rows 2 to 10 stay flat.

These comparisons are pure functions over the answer received, with
tests. Nothing is stored and nothing is scored again.

Each ranked Opportunity Card, including the first, has one button covering
the whole card. Hover or keyboard focus makes its Opportunity active on
the Globe. A single click, tap, Enter or Space pins that Opportunity and
opens the detail panel. The Details label or icon is part of the same
button. A sliding highlight marks the active row.

## Behaviour

| Event | Result |
|-------|--------|
| Page opens | Load `/api/meta` and start in Explore. Fetch other routes on navigation. Load the advanced filters and card detail including Pitch on first use. Offer to resume a saved Query. An explicit `anchorType` and `anchorId` in the address start a Query for that Anchor. |
| Return from results via Explore or Clear all | Clear the Query, selection and question. Return to the centred homepage. Ignore any outstanding answer. |
| First Composer focus in Explore | Dock the field, fade the greeting and mask, and enable browsing on the same Globe. Reserve space below the Globe for the full dock including examples, progress and notices. Keep keyboard focus. No Query runs. |
| Browse with AI off | A button under the greeting enables the same interactive Globe without a Composer. |
| Blur, Escape or an Interpret error while browsing | Keep the docked layout, camera and draft. Closing examples never exits browsing. |
| Reset view while browsing | Restore the centred homepage and initial camera. Keep the draft. The reset button, 0 outside an input and a double-click on empty space have the same effect. |
| Enter search from Explore | Return the Globe to 1× zoom and clear pan while keeping its orientation, for every way of starting a Query. |
| Any filter changes | Run the Query after 150 ms of no change; no AI call |
| The Anchor changes by hand | Result Type and goal return to their defaults for that Anchor (`query-spec.md` rule 9) |
| Question submitted | Progress line in the dock; with results on screen, send the current Query with the question (`ai.md`, refining). On success replace the whole Query with the result, then run it; on `unknown_name` show a Notice naming the name; on `stand_in` show a Notice that the Anchor stands in for the name and was chosen by the AI |
| Answer with `unknown_start` | Do not run the Query and keep what is on screen; show a Notice that the name is not in the data and the AI does not know it, asking for the public or the genre |
| AI error | Notice with `errors.{code}`; filters and results stay usable |
| New answer | Rows enter one after another, the first score counts up, the Globe updates (`../disc.md`) |
| Returning to this screen | Keep an active Query during in-app navigation and run it again with current data |

With results on screen, a question refines the current search unless it
starts a new one (`ai.md`); the Composer placeholder says so
(`ask.refinePlaceholder`). The conversation is the Filter Chips: there are
no chat bubbles and no list of earlier questions or answers on the page.

## States

- Loading ranked results may show the previous ranking at lower opacity. For factual searches and when no preview is available show three
  Skeleton cards. On failure clear the previous cards, counts and Globe ranks. Keep the current filters editable and offer a retry.
- No results: EmptyState "No opportunity matches these filters" and a
  "Clear filters" button. The Globe shows only the catalogue.
- Warning `anchor_unavailable`: Notice above the empty list.
- Explore is the default in both AI Switch states. It has no Query, result
  list, selected Opportunity or highlighted rank. Centre the greeting and
  Composer over the darkened Globe at all widths. Start with the examples
  closed. Keep catalogue counts at the edge and Resume available when
  there is a saved Query. With AI off, offer a button to browse the Globe.
  Browsing is part of Explore. It stays active through AI and language
  switches. The Globe can be searched without a Query until the user
  selects an Anchor, submits a question or applies filters.
- Explore is always available beside the Result Type options. It is an
  interface state, never a Result Type sent to the Engine. Selecting a
  group size explicitly runs a Query. Clearing the last Anchor with no
  remaining criteria returns to Explore.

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
   px the Globe is shown.
8. A fresh load and returning to Explore show no highlighted results in either AI Switch state.
9. Opening the Composer once unlocks the Globe until Reset or a return
   from search. Manual Mode can browse without calling a model.
10. Talent and Project previews work with pointer, touch and keyboard.
    Other Anchors and Explore show no preview.

## History and factual answers

In ranked Filters, offer Automatic, Discovery, Balanced and Proven chemistry.
Explain which connections earn more points. Show an explicit choice alongside
the results and in a removable chip. Explain when the Team is empty and the
preference has no effect. Removing the chip restores Automatic. Switching to
facts clears the preference.

Offer factual and ranked intent, anchorless people, profile selection with resolved weights, nested conditions and group Role slots in Filters. Show editable criteria as chips. Pause on missing evidence and explain how to clear it. Paginate factual Talent cards with the total and dated supporting credits, without Pitch or Score. Explain limited ranking evidence when no Anchor supplies a Target.

On `out_of_scope` show a localized Notice with a supported example,
preserve the current filters and draft and skip the search. If there are
earlier results, make clear they still belong to the previous search.

For a Project Anchor and for Projects for named Talents, offer a filter
requiring documented openings for everyone together. Show it as a removable
chip. Explain the listed openings, missing Roles and unknown capacity.
Individual results are alternatives. Label groups that cannot share the
openings, and show assignments when a group fits.

With a Talent Anchor offer Projects in the Result Type control. Show the
Project count and count hidden Projects. Rank Project markers on the Globe.
Name each Project on its card and include type, status, scoring profile,
Score, Fits Roles or an explicit indication that no Open Role is listed,
Reasons and Risks. Keep the Project search when clearing other filters.

With a Talent Anchor include Project Ideas for two or three members.
Show the resolved type, its scoring profile and group on the answer.
For automatic selection show the supporting credit and count. Offer the
second format when available, with its own evidence. Choosing it sets the
Project Type and ranks again with the same constraints. Clearing the type
restores automatic selection. Label lineup evidence and the no-credit fallback.
A Composer request for an idea opens the first card to show the concept.
Manual selection shows the list. Clearing a filter never creates a Project.

Use a question about collaborators for a request for past Project lists.
For fixed Project Ideas show all names, one flat card with compatibility
and no rank, and the supporting credits per Talent. Allow adding and
removing fixed members in Filters. Changing format keeps all names.
Offer a non-musical option and an initial Pitch brief with a preview of
recognized requirements in Filters. Manual entry runs without a model.
For existing Projects show all fixed Talents in the answer, with up to two
additional Talents editable in Filters. For unclear placement, show an
example distinguishing existing Projects from new ideas.

### Project facts

Show both names for a relationship. Give the documented total and a paged
list of Project titles, dates, credited Roles and available source links.
Label archive, shared billing and indirect evidence separately from direct
work. Keep the catalogue limitation visible even with no results.
Offer the same requests through Filters with a Talent, optional second
Talent, kind, Project scope and date range. Relationship requires two
Talents and uses the full catalogue. For films, offer a cast-only
switch in Filters and show when it is on above the list of credits.

### Role-specific collaborations

Offer independent required and excluded collaboration kinds in ranked
Filters. Show the selected rules as a removable chip. Card details show
dates, Project titles, both credited Roles and available sources for the
qualifying pairs. Describe a negative result as missing recorded history.
