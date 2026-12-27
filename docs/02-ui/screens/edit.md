# Screen: Edit

Route `/app/edit`. Features: F7 (AI path), F8.

The one place where data is changed. It is separate from the Ask screen on
purpose: asking never changes data, editing never searches.

## Layout, top to bottom

1. **Header.**
2. **Title** and one line: "Describe a change. Nothing changes until it is
   approved."
3. **Edit Box** (hidden when the AI Switch is off).
   - A text field of three lines, `md` size. Accepts typed or pasted text
     up to 4000 characters.
   - Submit with the button or Ctrl/Cmd+Enter. Empty text does nothing.
   - During Extract keep the text visible and the button in place. Disable
     repeat submissions and replace the arrow with the Composer's dotted
     Globe. Fade in “Pregătim propunerile…” / “Preparing proposals…” beside
     the same progress line below the box. Announce the status once.
     With reduced motion keep both indicators still.
   - Show local preparation separately from extraction. A lost response
     may still leave pending Proposals. Refresh Pending and History and
     ask the user to check before resubmitting. Never replay a write
     automatically. Keep the submitted text on failure.
   - Below it, two example sentences as muted text.
4. **Tabs:** Pending ({count}) | History.

With the AI Switch off, in place of the Edit Box: one line, "Open a
person's page and use Propose a change", with a link to the Ask screen.

From 1024 px the screen has the stage of the Ask screen: items 2 to 4 sit
in the left glass panel (the width of the result list) and scroll inside
it; the Globe takes the rest. Below 1024 px there is no Globe and the
panel is one column.

## The Globe on the Edit screen

The Globe shows the Proposals of the open tab, numbered as their cards
(`01`, `02`…), in the dimmed mode of the card detail: only what the active
Proposal touches is lit and named. Active means hovered, else selected,
else the first card. What a Proposal touches: the Talents and Projects
named in `before` and `after` (`talentId`, `talentAId`, `talentBId`,
`parentId`, the `talents` of a Project) and its `recordId`; a record not in
Active Data is not shown.

- Above the Globe: "Proposal {n} · {entity} · {status}", then the names
  of what it touches (the summary when it touches nothing on the Globe).
- The numbered selector below the Globe selects a Proposal and scrolls
  its card into view; hovering or focusing a card shows it on the Globe.
- After a decision, the decided Proposal stays on the Globe with its new
  status for the 4 s of the Toast, then the Globe returns to the list.
  After an approval the Globe is drawn again from the new Active Data.

## Pending tab

One card per Proposal, newest first. Cards are flat inside the panel; the
active one is marked with `mark`.

1. Its number, then the summary sentence in `md`.
2. Badges: action, entity, origin (`ai` shows the AI label).
3. Two columns, "Now" and "Proposed": the fields of `before` and `after`
   side by side; changed values marked with `mark`. For `add`, "Now"
   says "Does not exist". For `remove`, "Proposed" says "Removed".
4. Reason and Source lines.
5. Buttons: Approve (primary), Edit (secondary), Reject (danger, ghost).

Edit turns the "Proposed" values into inputs; then "Approve with changes".

## History tab

Same cards without buttons, with "Approved / Rejected on {date}".

## Behaviour

| Event | Result |
|-------|--------|
| Text submitted | Progress line under the Edit Box; on success the new Proposals appear at the top of Pending and the field is cleared; `0` Proposals shows the Notice "No change found in the text" and keeps the text |
| AI error | Notice with `errors.{code}`; the text is kept; the lists stay usable |
| Approve | Call decision; Toast "Approved"; card leaves the list; header count updates |
| Reject | Same with "Rejected" |
| `proposal_stale` | Notice on the card: "The record no longer exists"; only Reject stays enabled |
| `already_decided` | Reload the list |

## States

Pending empty: EmptyState "Nothing to approve". Loading: Skeleton cards.

## Done means

1. Demo step 4: typing the sentence creates a pending Proposal that shows
   before, after, Source and reason; approving it changes the results on
   the Ask screen.
2. A rejected Proposal changes nothing in Active Data.
3. Every decided Proposal is in History with its decision date.
4. With the AI Switch off there is no Edit Box and no request to
   `/api/ai/*`; Pending and History still work.

A partial calendar release shows the original blocked dates and all
remaining blocked dates side by side. The summary names the exact days
being released. The original reason stays with both remaining intervals.
