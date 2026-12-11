# Specs

_Date: 2026-11-28_
_Status: requires author review_

The shared, durable description of Hestia. Technical specs live next to the code they
describe; this folder holds what every area shares.

## Index

| File | What it is |
|---|---|
| [domain/glossary.md](domain/glossary.md) | The product vocabulary: Spanish term, code identifier, database name. Read first. |
| [guide.md](guide.md) | How specs are written, split, checked and kept true. |
| [security-baseline.md](security-baseline.md) | The security rules this project follows, adapted to Supabase and Vercel. |
| [Navi expenses pilot](../supabase/specs/contracts/navi-expenses.md) | Private API contract for the demo dwelling. |
| [Importación de Economía para Navi](../supabase/specs/contracts/navi-economy-import.md) | Contrato del piloto de importación por API en Casa de Navi. |
| [../frontend/specs/README.md](../frontend/specs/README.md) | The frontend's specs. |

The database is described by [`db/schema.sql`](../db/schema.sql) itself; the spec layer
points at it instead of restating it.

## Where each change goes

| Change | File |
|---|---|
| Business concept, or its vocabulary | `specs/domain/glossary.md`, or `specs/domain/{concept}.md` once a concept needs more than a glossary row |
| Table, column, constraint or RLS policy | `db/schema.sql` (plus `db/reset.sql` and `db/verify.sql` when the set of tables changes) |
| New pattern for new frontend code | `frontend/specs/conventions.md` |
| Structural frontend decision (library, folder model, alias) | `frontend/specs/architecture.md` |
| Slice internals, for a slice that crosses the selectivity bar | `frontend/specs/features/{slice}.md` |
| A procedure that will be run again | `frontend/specs/recipes/{task}.md` |
| A decision replaced, or too big for a spec bullet | `specs/decisions/NNNN-title.md` |

Spec and code ship in the same commit. A change that spans domain and code updates both.
