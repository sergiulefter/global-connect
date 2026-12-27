# Screen: Ask

Route `/app`. Features: F1, F2, F3, F4, F9.

The screen is part chat, part search page. The user types as in a chat; the
answer is never a paragraph of text. It is Filter Chips and cards, with the
Globe beside them showing the same answer in space.

## Layout

Regions and widths are in `design-system.md`, "Layout".

1. **Header.** On this screen its centre holds the Anchor select (one
   searchable select, grouped by People, Projects, Brands, Genres,
   Audiences, without the groups that have no records, with a button that
   clears it), the Result Type control
   (Explore / People / Group of 2 / Group of 3) and a "Filters" button with the number
   of filters that have a value. From 1024 to 1279 px, show the product
   logo alone to leave room for the selected Anchor.
2. **Result list** (left panel).
   - **Answer line** in `xl`. One sentence that says what was understood,
     built by the Interface from the Query, never by the AI: "People for
     INNA, for a song, who have not worked together". Muted lines under it,
     each only when it applies:
     - "Could not filter by “{words}”." for `notApplied`;
     - "{n} people not shown: {reasons}" when `hidden` has a count above 0;
     - "We have no data on availability." when the Query has a period and
       `availabilityKnown` is false;
     - "We have no data on fees." when the Query has a budget and a listed
       Talent has no Fee;
     - "The catalogue is partial: only credits with a public source."
   - **Filter Chips.** Only for fields the sentence does not say, at most 2.
     The sentence says the Roles of a group and a simple history ("People who
     worked with Smiley on music videos"). The rest fold into "Applied
     filters ({n})", which opens the "Filters" panel. No chip for the Anchor while the Anchor select shows it.
     Removing a chip resets that field. "Clear all" appears with 2 or more.
   - **Opportunity Cards** start with the first three results. When more
     are available, a button reveals the rest. The full-screen conversation
     shows them all from the start, in two columns, and going back to the
     Globe keeps them open. Preserve the full ranking
     for comparisons. Factual lists show the first three entries before
     exposing the existing pagination. Keep totals visible.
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
4. **Conversation and Composer.** Keep the Composer at the foot of the left
   panel with the scrollable conversation above it. Show the greeting,
   catalogue counts (People and Projects), three examples, recent questions and Resume on entry.
   Keep the Globe interactive alongside. Show the submitted question with
   its cards. Each follow-up appears below the previous results. Keep
   earlier answers visible in chronological order, with independent
   expansion. Resuming an earlier answer reruns its Query against current
   data. After reload show previous names from the ordered IDs until resumed.
   - Show changes to filters and flag unchanged requests. Keep goal and
     Division controls with the answer. Preserve the active answer on
     interpretation errors. An earlier answer stays accessible on failure.
   - Enter sends, Shift+Enter inserts a line, Escape releases focus. The
     draft grows to three lines. Clear after success, retain failed drafts.
     Keep progress and the rotating send icon visible during a request.
   - Manual Mode hides the Composer. Selection, comparison, changing a
     group member and Filters work without a model.
   - Show local preparation separately from generation. During Interpret,
     Stop or Escape returns the editable draft and previous results. Offer
     Retry after failure, with the same question and clarification context.
     A manual filter change or reset supersedes an unfinished question.
   - Let the user stop waiting for a Pitch or revision and retry in place.
     Keep the prior version and requested edit on failure. Never retry a
     failed generation automatically on reopening a card.
5. **"Filters" side panel:** every other Query field (period, collaboration,
   Talent types, Persona filters and the rest of `query-spec.md`), with
   "Reset" and "Apply".

Below 1024 px use the full width for the conversation and pinned Composer.
Offer the Globe as a separate view. Keep the compact Header controls available.

## Following up on a result

Store the last 20 turns in this tab's session storage. Keep the Query,
question, summary, ordered result and member IDs, selection and Data
Version. Keep optional reasons for exclusions local. New conversation
clears the thread. Recent questions retain their existing separate limit.
Never send the transcript or private notes to a model. Check the version
and order again before using a selection. Ask for clarification when
a reference is ambiguous. Selection uses displayed order, never hover.

Compare two ranked cards with their Reasons. From factual cards, select
up to three Talents for a Project Idea or Project search. For an open
group or idea, replace one partner by keeping the other members in their
assigned positions. Keep the Anchor, roles and conditions. Exclude the
departing member and, only on request, others shown. Use existing Query
positions and exclusions before ranking. Explain conflicts without
loosening requirements. A fixed brief requires an explicit edit in Filters.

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
learns where to look and the card can be read aloud:
**who**, **why this one**, **what to check**. The score and the points per
Reason appear only in the detail panel. All cards have the same size and
show no rank. Their order is the Engine's.

All text follows `design-system.md`, "Text of an answer".

1. **Who.** One unit per member, in this order: a dot in its Division
   colour (the same as the portrait rim on the Globe), the name in
   `base` 600, one word in `xs` muted, and the External badge for an
   External Talent. The word is the Role the member has in this answer when
   the question asked for Roles ("George Tănase, Comedian"), otherwise its
   Talent type. Members with a Role come in the order of the question. A
   unit never breaks inside; when the units do not fit on one line, a whole
   unit moves to the next line. There is no separator between units and no
   name shown twice. Then, on its own line, the total Reach ("in
   total" for a group; with an
   arrow for one member whose Trend rises or falls) and the Fits Roles:
   "Possible role: {roles}", unless every card has the same. For a group
   whose members do not fit the same Roles, only those who fit are named.
   No Fee.
2. **Why this one.** One sentence, without points, with one real Project by
   its short name and "+{n}" for the other Projects behind the same reason.
   The first of these that has a Project:
   - the members, or the person and the Anchor, worked together;
   - they have done the kind of Project asked for (`experience`);
   - they share a collaborator (`connection`, distance 2). The sentence says
     both steps and names the Project of the second one: "{member} worked
     with {via}, who worked with {name} on “{project}”".
   On a Project card the link to the people already in it comes first, and
   what the members did together comes last.
   For one person with a Talent Anchor the shared collaborator comes before
   the experience: it is what sets that person apart. A sentence that an
   earlier card already says gives way to the next one the card has.
   When a card has no Project to name, it says the shared Audience or Genre
   with its count, else "No documented Project for this request." When no
   card of the answer has one, that is written once above the list. Skills,
   Platform and home are editorial labels and stay in the detail panel.
3. **What to check.** One line: places that do not fit the group, else the
   first Risk, then "+{n}" for the others, except `reach_gap`, which is
   never on a card. It does not name a Project. No count of Unknowns.

When the question sets a condition per person or a team rule, each card shows
who meets it, one line per condition, before "Why this one": "Ștefania: at
“NIBIRU”". The detail has the evidence. When the answer uses an Open Role count,
show once that it is estimated from the format of the show.

Each ranked Opportunity Card has one button covering
the whole card. Hover or keyboard focus makes its Opportunity active on
the Globe. A single click, tap, Enter or Space opens the detail panel and
shows that Opportunity on the Globe. It does not select it: only the
"Choose" button selects a result for the next question. The Details label or icon is part of the same
button. A sliding highlight marks the active row.

## Behaviour

| Event | Result |
|-------|--------|
| Page opens | Load `/api/meta` and start in Explore. Fetch other routes on navigation. Load the advanced filters and card detail including Pitch on first use. Offer to resume a saved Query. An explicit `anchorType` and `anchorId` in the address start a Query for that Anchor. |
| New conversation, Explore or Clear all | Clear the thread, Query, selection and draft. Ignore outstanding answers. |
| Browse | The Globe works immediately. Reset restores the camera and keeps the draft. |
| Enter search from Explore | Return the Globe to 1× zoom and clear pan while keeping its orientation, for every way of starting a Query. |
| Any filter changes | Run the Query after 150 ms of no change; no AI call |
| The Anchor changes by hand | Result Type and goal return to their defaults for that Anchor (`query-spec.md` rule 9) |
| Question submitted | Progress line in the dock; with results on screen, send the current Query with the question (`ai.md`, refining). On success replace the whole Query with the result, then run it; on `unknown_name` show a Notice naming the name; on `stand_in` show a Notice that the Anchor stands in for the name and was chosen by the AI |
| Answer with `unknown_start` | Do not run the Query and keep what is on screen; show a Notice that the name is not in the data and the AI does not know it, asking for the public or the genre |
| AI error | Notice with `errors.{code}`; filters and results stay usable |
| New answer | Rows enter one after another, the Globe updates (`../disc.md`) |
| Returning to this screen | Keep an active Query during in-app navigation and run it again with current data |

Handle explicit card selections and member replacement locally. For
other questions, Interpret receives only the current Query and new text.

## States

- Loading ranked results may show the previous ranking at lower opacity. For factual searches and when no preview is available show three
  Skeleton cards. On failure clear the previous cards, counts and Globe ranks. Keep the current filters editable and offer a retry.
- No results: EmptyState "No opportunity matches these filters" and a
  "Clear filters" button. The Globe shows only the catalogue.
- Warning `anchor_unavailable`: Notice above the empty list.
- Explore is the default in both AI Switch states. It has no Query, result
  list, selected Opportunity or highlighted rank. Show the greeting and
  examples in the conversation panel. Resume is available for a saved Query.
- Paused on a criterion: the answer line names it, the Notice under it says
  that there is no data about it and what to do.
- Explore is always available beside the Result Type options. It is an
  interface state, never a Result Type sent to the Engine. Selecting a
  group size explicitly runs a Query. Clearing the last Anchor with no
  remaining criteria returns to Explore.

### Recording credits

Offer a song or music video selector and optional Talent in Project facts.
Show one dated card with a source link. Distinguish performers, music,
lyrics and unspecified writing. Address a named Talent directly, including
when a performance is undocumented. Label gaps without implying that an
uncredited person did not contribute. Preserve the card in the conversation.

## Done means

1. Demo steps 0, 1, 3, 5 and 6 can be done on this screen.
2. Every Query field can be set and cleared by hand.
3. Each of the five Anchor kinds can be chosen in the Anchor select.
4. With the AI Switch off there is no Composer and no request to
   `/api/ai/*`.
5. No text written by the model appears on this screen.
6. Every sentence of "why this one" names one real Project and no card breaks
   the limits of "Text of an answer". At 1440 px the
   first result starts in the top quarter of the screen. The answer line,
   the cards and the detail use no glossary term (Talent, Query, Anchor,
   segment, reach) in either language.
7. At 375 px width nothing overflows and the filters are usable; at 1024
   px the Globe is shown.
8. A fresh load and returning to Explore show no highlighted results in either AI Switch state.
9. The Globe is interactive from entry. Manual Mode can browse without calling a model.
10. Talent and Project previews work with pointer, touch and keyboard.
    Other Anchors and Explore show no preview.

## History and factual answers

In ranked Filters, offer Automatic, Discovery, Balanced and Proven chemistry.
Explain which connections earn more points. Show an explicit choice alongside
the results and in a removable chip. Explain when the Team is empty and the
preference has no effect. Removing the chip restores Automatic. Switching to
facts clears the preference.

Offer factual and ranked intent, anchorless people, profile selection with resolved weights, nested conditions and group Role slots in Filters. Show editable criteria as chips. Pause on missing evidence and explain how to clear it. Paginate factual Talent cards with the number of supporting credits and the latest one, without Pitch or Score. All dated credits are in the detail. Explain limited ranking evidence when no Anchor supplies a Target.

On `out_of_scope` keep the current filters and skip the search. Show the
question, its Scope Reason and one button per Nearest Query in the
conversation. Use the Query sentence or a short action for count units
and connections. A button runs the Query without a model. Keep the
original question available through Edit question and clear the Composer
for the reply. Use the same layout for an unclear selection, unknown
starting point or missing campaign brief.

For a Project Anchor and for Projects for named Talents, offer a filter
requiring documented openings for everyone together. Show it as a removable
chip. Explain the listed openings, missing Roles and unknown capacity.
Individual results are alternatives. Label groups that cannot share the
openings, and show assignments when a group fits.

With a Talent Anchor offer Projects in the Result Type control. Show the
Project count and count hidden Projects. Rank Project markers on the Globe.
Name each Project on its card and include type, status, Fits Roles or an
explicit indication that no Open Role is listed, the sentences of "why this
one" and the first Risk. Keep the Project search when clearing other filters.

With a Talent Anchor include Project Ideas for two or three members.
Show the resolved type and group on the answer.
For automatic selection show one line with the count and the latest
supporting credit. Offer the second format when available. "Why this format?"
opens the rule and the evidence of both, one line per Talent. Choosing it sets the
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
list of Projects: the short name, then type and date, then what the name
leaves out, the credited Roles and the available source links. People with
the same Role share one line.
Label archive, shared billing and indirect evidence separately from direct
work. Keep the catalogue limitation visible even with no results.
Offer the same requests through Filters with a Talent, optional second
Talent, kind, Project scope and date range. Relationship requires two
Talents and uses the full catalogue. For films, offer a cast-only
switch in Filters and show when it is on above the list of credits.

### Role-specific collaborations

Offer independent required and excluded collaboration kinds in ranked
Filters. Let each active rule have its own start and end dates. For a
required rule with dates, offer an option to exclude shared work of that
kind outside the period. Show the selected rules as a removable chip. Card details show
dates, Project titles, both credited Roles and available sources for the
qualifying pairs. Describe a negative result as missing recorded history.

## Clarifications in the conversation

When a follow-up needs a previous list that is missing, explain what
is missing and offer Edit question. Do not run a broader search.

For a supported member replacement without a selection, ask which group
to edit inline. Show the groups by name in displayed order, starting with
the same preview as the results. Only a tap on a named choice applies the
pending edit. A typed option number cannot confirm it. Verify the list
again before applying the original request, and keep both the request and
the chosen names in the conversation. A new search leaves the edit behind.

When a song and music video could apply to both guests or to separate
guests, ask inline before showing groups. Offer both choices, accept a
typed answer and keep the original question and choice in the conversation.

Ask how to count collaborations inline. Offer shared Projects and distinct
partners as separate actions, with an example of repeated work. Support
both units in direct history Filters. For general fit or future opponents,
explain the limit first and run the relationship search only on request.
For a budgeted unknown Brand without targeting, prompt for an audience or
platform. Offer quick replies and accept a typed target. Preserve the
original question, Budget and missing Fee warning on continuation.
