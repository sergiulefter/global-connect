# Build plan

Saturday 12 December: build from 10:00, freeze at 18:30, preliminaries
from 20:00. After the preliminaries: the evening, the night and about 1
hour on Sunday before hand-in.

There are no written tasks. The team agrees by voice who builds what, and
each developer tells their agent what to build. This file gives the order,
the docs to read for each part, and what to cut.

## The deadline is 20:00

The preliminaries start on Saturday at 20:00. Jurors come to the tables,
ask questions and want a short presentation: the table version in
`00-product/demo-script.md`. About 380 teams compete for 11 places in the
final. Work done after 20:00 counts only if the team is selected.

So the scope is split in two:

- **Before 20:00:** only what the table version uses, then the extras
  below, in their order. What is not reached by 18:30 moves after 20:00.
- **After 20:00:** everything else, for the final (full demo script,
  `product.md` section 9).

## Phases and checkpoints

| Time | Phase | What must be on screen at the end |
|------|-------|-----------------------------------|
| 10:00–11:00 | Setup | App shell in the final look, data loaded |
| 11:00–14:00 | Search works | Filters with a Project Anchor produce ranked `people` cards; the card detail shows Reasons, Connection Path and Risks (Manual Mode) |
| 14:00–17:00 | Loop works | Interpret (table step T1); Edit screen with Extract and approval, results change (table step T3) |
| 17:00–18:30 | Table extras | In this order, as far as time allows: `groups` without an Anchor, the Disc, Pitch, AI Switch |
| 18:30 | Freeze | No new feature until the preliminaries end. Only fixes to the table version |
| 18:30–19:30 | Rehearse | Table version three times on the demo laptop, once by the producer alone; provider chosen at 19:00 (`05-ops/risks.md` risk 23) |
| 19:30–20:00 | Ready | Demo laptop on the frozen commit; "Before the preliminaries" in `05-ops/risks.md` |
| 20:00–end | Preliminaries | Table version for each juror; "Between jurors" after each one; the demo laptop is not touched |
| After the preliminaries | Final | The "After 20:00" list, then the full demo script |
| Sunday | Hand-in | Backup video, project description, submission |

Checkpoints: at 14:00 Search must work, at 17:00 the Loop. If the Loop is
not working at 17:00, skip the extras and finish it. If the Edit screen
is not working at 18:30, the table version drops T3 (see the table
version in `00-product/demo-script.md`).

## Before 20:00, in this order

1. Scaffold, shared schemas, database with seed and reset, theme and base
   components, translations, model client.
2. Engine 1, with the Risks, Unknowns and `hidden` of Engine 3 that the
   table version shows (`over_budget`, "1 person not shown").
3. Meta and opportunities endpoints, Ask screen, card detail panel.
4. Composer and Interpret.
5. Proposals, Edit screen (Pending, History), Edit Box and Extract.
6. Extras, in this order: `groups` without an Anchor (for step 5), the
   Disc without its extras, Pitch, AI Switch.

## After 20:00

Talent Anchor and `groups` with a Talent Anchor; Brand, Genre and Segment
Anchors with the Exclusivity rule; the three pages and the Talent form;
the English text checked on every screen; phone layout; the run on the
hosted model; Disc extras; the method demo. The cut order below applies
to this part.

## Build order

A part may be started only when the parts it needs exist.

| Part | Needs |
|------|-------|
| Project scaffold, scripts, folders | nothing |
| Shared schemas (Query, Opportunity, Proposal, errors) | scaffold |
| Database schema, seed with Graph rules, reset | scaffold |
| Theme, base components, Header | scaffold |
| Translation module and message files | scaffold |
| Model client and AI status | scaffold |
| Engine 1: Target for a Project, Candidates, `people`, score, Reasons | shared schemas |
| Engine 2: Talent Anchor and `groups` | Engine 1 |
| Engine 3: Brand, Genre and Segment Anchors; Risks, Unknowns, `hidden` | Engine 1 |
| Proposals: create, apply, decide | shared schemas, database |
| Meta and opportunities endpoints | Engine 1, database |
| Ask screen: filters, chips, results | components, translations, opportunities endpoint |
| Card detail panel | Ask screen |
| Disc | Ask screen, meta endpoint |
| Composer and Interpret | Ask screen, model client |
| Edit screen: Pending, History | components, translations, proposals |
| Edit Box and Extract | Edit screen, model client |
| Talent page and form | components, translations, proposals |
| Project and Brand pages | Talent page |
| Pitch | card detail, model client |
| AI Switch everywhere | Interpret, Extract, Pitch |

The shared schemas are built first and then changed only with both
developers' agreement. Interface parts need only the endpoint contracts in
`01-architecture/api.md`; they can start against fixed sample responses
before the endpoints exist.

## Reading map

When asked to build a part, read `00-product/glossary.md` and
`00-product/product.md`, then the docs in this table. The work is done when
every "Done means" line in those docs is true.

| Part | Read |
|------|------|
| Scaffold | `01-architecture/stack.md`, `01-architecture/ai.md` (environment variables only) |
| Shared schemas | `query-spec.md`, `engine.md` (step 5), `api.md`, `data-model.md` |
| Database, seed, reset | `data-model.md`, `03-data/dataset-template.md` |
| Theme, components, Header | `02-ui/design-system.md` |
| Translations | `02-ui/i18n.md` |
| Model client | `01-architecture/ai.md` |
| Engine 1, 2, 3 | `engine.md`, `query-spec.md`, `data-model.md` |
| Proposals | `data-model.md`, `api.md` |
| Endpoints | `api.md`, `overview.md` |
| Ask screen, Composer | `02-ui/screens/ask.md`, `query-spec.md`, `design-system.md`, `i18n.md` |
| Card detail | `02-ui/screens/card-detail.md`, `engine.md` (step 5) |
| Disc | `02-ui/disc.md`, `02-ui/design-system.md`, `api.md` (meta, opportunities) |
| Edit screen, Edit Box | `02-ui/screens/edit.md`, `data-model.md` |
| Pages | `02-ui/screens/pages.md`, `data-model.md`, `api.md` |
| Interpret, Extract, Pitch | `ai.md`, `api.md`, the screen that shows the result |
| AI Switch | `product.md` F9, `ai.md` |
| Demo run | `00-product/demo-script.md`, `05-ops/risks.md` |
| Fallback run | `05-ops/models.md` |
| Hand-in | `05-ops/submission.md` |

## If time runs out before the final, cut in this order

1. Method demo (stretch).
2. Disc extras: the catalogue on the rim, parallax, ambient motion.
3. Genre and Segment Anchors.
4. Brand page, then Project page (names stop being links to them).
5. Persona filters (`energyLevels`, `communicationStyles`); Persona stays
   visible.
6. Brand Anchor and the Exclusivity rule.
7. Edit-then-approve on the Edit screen; "remove" actions in the Talent
   form.
8. The Disc itself: the list alone is the whole answer.
9. `groups` with a Talent Anchor (keep `groups` without an Anchor).
10. English polish.

Before 20:00, never cut anything the table version uses. For the final,
never cut anything the demo script uses: a Project Anchor with `people`
results, the eight Reasons, the `over_budget` Risk, `includeExternal`, the
Edit screen with Extract and approval, one `groups` question, the AI
Switch.
