# Screen: Pages (Talent, Project, Brand)

Routes `/talents/{id}`, `/projects/{id}`, `/brands/{id}`. Features: F6, F7
(form path).

Three pages built from one template: a title block, then lists. Every name
of a Talent, Project or Brand anywhere in the app links to its page. A
Genre or Audience Segment name links to the Ask screen with that Genre or
Segment as the Anchor. This is how the user moves through the data from
any starting point.

Every page has, next to the title, the button "Find people for this". It
opens the Ask screen at `/app?anchorType={kind}&anchorId={id}`.

## Talent page

1. **Title.** Name in `xl`; type badge; External badge; Division; Reach
   ("not known" when empty) with Trend; bio.
2. **Persona.** Energy Level, Energy Type, Communication Style.
3. **Genres**, **Audience Segments**, **Skills**, **Roles** they can play,
   **Platforms**: plain comma lists. Each Audience Segment shows its age
   band, geography and interest in `text-muted`.
4. **Availability.** List of unavailability periods: dates, reason.
   EmptyState line "Available, no periods recorded" when none.
5. **Commercial.** Fee ("not known" when empty); Exclusivities: "{brand},
   {category}, {dates}"; Brands worked with: name, category, number of
   Projects.
6. **Projects.** Newest first: title, type, dates, status, role, Brand, and
   "with {other Talents}" as links.
7. **Worked with.** Collaborators, most shared Projects first: name and
   count.
8. **Restrictions.** "Must not be combined with {name}: {reason}".
9. **Pending Proposals** about this Talent, when any: summary and a link to
   the Edit screen.

## Project page

1. **Title.** Title in `xl`; type badge; status badge; dates; Brand;
   Budget ("not known" when empty); for a `video_series`, whether it has
   Returning Guests; description.
2. **Part of.** The Parent Project, when there is one. **Contains.** Its
   episodes or editions, newest first, when it has any.
3. **Open Roles.** "{role} x {count}". **Needs.** Skills as a comma list.
4. **Genres**, **Audience Segments**, **Platforms**: plain comma lists.
5. **People.** Name, Role, External badge.

## Brand page

1. **Title.** Name in `xl`; Brand Category.
2. **Audience Segments.** Plain comma list.
3. **Projects.** Newest first: title, type, dates, status.
4. **People.** Everyone on those Projects: name and number of Projects.
5. **Exclusivities held.** "{talent}, {dates}".

## Source lines

Every item that comes from an (S) record ends with a muted line: "Source:
{source} · updated {date}".

## Propose a change (Talent page only)

A "Propose a change" button opens a Panel with a form:

1. What: one of — mark unavailable; remove an unavailability; edit details
   (any field of the `talent` row in `data-model.md`, "shape of `after`");
   add a Project; remove a Project; add a Restriction; remove a
   Restriction; remove this Talent.
2. The fields for that choice (see `data-model.md`, shape of `after`).
3. Reason (required) and Source (required, prefilled "Marketing team").
4. "Send for approval" calls `POST /api/proposals`, shows a Toast, closes.

The form is available whether the AI Switch is on or off.

## States

Loading: Skeleton. Unknown id: EmptyState "Not found" with a link back.

## Done means

1. Every fact from an (S) record has a Source line.
2. Sending the form creates a pending Proposal and changes nothing on the
   page except the pending list.
3. From any page the user can reach any other page by following links, and
   start a search from it with one click.
4. The lists "Worked with" and "Brands worked with" change after an
   approved Proposal adds a Project, with no stored copy.
5. No graph or diagram is drawn.

Count only realized direct credits in collaborators. Keep co-participation and proposed Projects visible as labelled history, without implying collaboration.
