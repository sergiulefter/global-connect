# Build plan

12 hours on Saturday 12 December (10:00–22:00), about 1 hour on Sunday
before hand-in.

There are no written tasks. The team agrees by voice who builds what, and
each developer tells their agent what to build. This file gives the order,
the docs to read for each part, and what to cut.

The scope is larger than 12 hours allow with comfort. The cut order at the
end of this file is part of the plan, not an emergency measure. Decide at
hour 4 and at hour 7 what to cut.

## Phases and checkpoints

| Hours | Phase | What a juror walking past must be able to see at the end |
|-------|-------|----------------------------------------------------------|
| 0–1   | Setup | App shell in the final look, data loaded |
| 1–4   | Search works | Filters with a Project Anchor produce ranked `people` cards with details (Manual Mode, one Anchor kind) |
| 4–7   | Loop works | Interpret works; Edit screen: propose, approve, results change; Talent and `groups` results work |
| 7–9   | Complete | Pitch, the three pages, Brand, Genre and Segment Anchors, both languages |
| 9–10  | Demo run | Demo script passes on the local model |
| 10–12 | Harden | Fallback test, phone layout, polish. No new features after hour 10 |
| Sunday| Hand-in | Backup video, project description, submission |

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

## If time runs out, cut in this order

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

Never cut anything the demo script uses: a Project Anchor with `people`
results, the eight Reasons, the `over_budget` Risk, `includeExternal`, the
Edit screen with Extract and approval, one `groups` question, the AI
Switch.
