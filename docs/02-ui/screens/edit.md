# Screen: Edit

Route `/edit`. Features: F7 (AI path), F8.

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
   - Below it, two example sentences as muted text.
4. **Tabs:** Pending ({count}) | History.

With the AI Switch off, in place of the Edit Box: one line, "Open a
person's page and use Propose a change", with a link to the Ask screen.

## Pending tab

One card per Proposal, newest first:

1. Summary sentence in `md`.
2. Badges: action, entity, origin (`ai` shows the AI label).
3. Two columns, "Now" and "Proposed": the fields of `before` and `after`
   side by side; changed values marked with `accent-soft`. For `add`, "Now"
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
