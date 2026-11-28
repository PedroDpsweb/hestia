# Hestia

Home management that starts from the property's floor plan. Hestia keeps the spaces of a
home (floors and rooms), the elements placed on its plan (light points and their bulbs,
water points, shutoff valves, appliances), its expenses and taxes, its utility and insurance
contracts and its documents, and shows indicators over all of them.

## Run it

Requirements: the Node version in `.nvmrc`, Corepack (`npm install --global corepack` if your
Node does not bundle it), and Python 3 for the spec checks.

```bash
corepack enable
git config core.hooksPath scripts/hooks
cd frontend
pnpm install --frozen-lockfile
pnpm start
```

Before the app can sign in, a Supabase project must exist and its URL and publishable key
must be in `frontend/src/environments/`. The database is created by running `db/schema.sql`
against it, and `db/verify.sql` proves that each owner sees only their own data.

## Where things are

| Path | What |
|---|---|
| `frontend/` | the Angular app |
| `db/` | the database as SQL: schema, reset, RLS verification |
| `specs/` | shared specs: glossary, spec guide, security baseline |
| `ROADMAP.md` | product phases |
