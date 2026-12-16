# Documentation

Everything needed to build Global Connect in 12 hours. Every file is FINAL
unless it says otherwise. Terms in Capitals are defined in
`00-product/glossary.md`.

For **Local AI operations**, start with [Managed Mac](05-ops/models.md#managed-mac).
It covers page visits, idle release, daily prompt changes, SSD recovery,
deployment checks and measured startup times. The private manager's
README on the Mac covers service maintenance and rollback.

## Reading order

1. `00-product/glossary.md`
2. `00-product/product.md`
3. `00-product/demo-script.md`
4. `01-architecture/overview.md`
5. `01-architecture/stack.md`
6. `01-architecture/data-model.md`
7. `01-architecture/query-spec.md`
8. `01-architecture/engine.md`
9. `01-architecture/api.md`
10. `01-architecture/ai.md`
11. `02-ui/design-system.md`, `02-ui/disc.md`, `02-ui/i18n.md`, `02-ui/screens/*`
12. `03-data/dataset-template.md`
13. `04-build/agent-rules.md`, `04-build/plan.md`
14. `05-ops/*`

## Source of truth and dependency map

When a file on the left changes, check every file on the right.

| Source of truth for | File | Dependents |
|---------------------|------|------------|
| Names | glossary.md | every file |
| Scope and features | product.md | demo-script, screens, plan, AGENTS |
| Tables, fields, allowed values | data-model.md | query-spec, engine, api, ai, dataset-template, screens |
| The Query | query-spec.md | engine, api, ai, screens/ask, screens/pages |
| Target, scoring, Reasons, Risks, Unknowns | engine.md | api, i18n, screens/ask, screens/card-detail, dataset-template |
| Endpoints | api.md | screens, ai |
| AI jobs and model access | ai.md | api, models, risks |
| Colours, type, effects, components | design-system.md | Globe, screens |
| The Globe | disc.md | screens/ask |
| Demo | demo-script.md | dataset-template, plan, risks |

## Rule for all docs

No file repeats a definition owned by another file. It points to it.
