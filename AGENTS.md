# Hestia

Total home management starting from the property's floor plan: spaces, elements, expenses,
contracts and documents, with indicators over everything. v1 manages multiple dwellings for one
owner.

Stack: Angular (standalone, zoneless, signals) · NGXS · Angular Material · Tailwind ·
Transloco · Supabase (Postgres, Storage, Auth) · Vercel. No server of our own.

## Commands

| Where | Command |
|---|---|
| repo root | `python3 scripts/check_specs.py` — spec header and link check |
| repo root | `git config core.hooksPath scripts/hooks` — once per clone |
| `frontend/` | see [frontend/AGENTS.md](frontend/AGENTS.md) |
| Supabase | `psql "$SUPABASE_DB_URL" -f db/schema.sql`, `-f db/verify.sql`; `db/reset.sql` is destructive |

## Non-negotiable rules

- Spec and code ship in the same commit.
- Code, comments, database names and i18n keys are English.
- Isolation is RLS only; `db/schema.sql` is the database.
- Every spec carries `_Date:` and `_Status:`; agents write `requires author review` and never
  set `active`.
- Change plans go in `.plans/` (gitignored), never in `specs/`.

## Git

Conventional commits with a scope and a lowercase subject (`feat(auth): restore session on
boot`). One logical change per commit. No attribution trailers. Never commit `.env`; never
push unless the owner asks.

## Reading order

1. [specs/domain/glossary.md](specs/domain/glossary.md)
2. [specs/guide.md](specs/guide.md)
3. [frontend/specs/architecture.md](frontend/specs/architecture.md)
4. [frontend/specs/conventions.md](frontend/specs/conventions.md)

Where each change goes: [specs/README.md](specs/README.md).
