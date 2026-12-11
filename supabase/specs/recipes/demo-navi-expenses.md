# Run the Navi expenses demo

_Date: 2026-12-11_
_Status: requires author review_

From the repository root with Docker and Deno 2.6 or later:

```sh
deno run --allow-read --allow-run=docker,deno --allow-net=127.0.0.1 scripts/demo_navi_expenses.ts
```

The script creates a disposable Postgres 17 container, generates credentials in memory,
loads [synthetic fixtures](../../../db/demo/navi-expenses.sql) and starts the actual
[Edge Function entry point](../../functions/navi-expenses/index.ts) on loopback. The client
calls [the Navi HTTP contract](../contracts/navi-expenses.md) at
`POST /functions/v1/navi-expenses`. The script tears down the workers and database on
completion. It verifies both the canonical schema and the additive migration against stock
Postgres with a minimal local stand-in for the Supabase Auth and Storage database objects.

The demo checks the entire expense lifecycle, pagination, monthly totals, owner and dwelling
isolation, field and body limits, credential rotation and the default-off switch. The
concurrency check sends 125 requests across two workers and verifies exactly 100 admissions and
25 responses with `429`. It checks that an over-limit write leaves the expense table unchanged.

## Isolated pilot configuration

An operator applies the schema or additive migration to a dedicated test database and creates
a synthetic owner and dwelling. The operator inserts one `navi_pilot.scope` row whose
`user_id` and `space_id` belong to that dwelling. The scope is initially disabled. Set a
random password for the `hestia_navi` role using the interactive psql command
`\password hestia_navi`, then allow that role to log in. Set these two values in the
function's server-side secrets store.

| Variable | Value |
| --- | --- |
| `NAVI_DATABASE_URL` | Connection URI for the dedicated `hestia_navi` login. Use a TLS endpoint outside loopback. |
| `NAVI_TOKEN_SHA256` | Lowercase hex SHA-256 digest of the pilot bearer token. |

Keep the plaintext pilot token in Navi's secret store. The function accepts it on the
`Authorization` header and validates it before any database access. In a dedicated test
database, set `navi_pilot.scope.enabled` to `true` for the fixture row to admit calls, and
set it to `false` to stop admitting calls. Keep admissions disabled while replacing a token
until the function receives the replacement digest. The daily count remains in Postgres
through restarts, token replacement and changes to the switch.

## Private viewer and release checks

The browser route is `/demo/navi-expenses` on the existing Hestia host. Treat the viewer
and fixture owner as two different Auth identities. The operator uses a synthetic owner
created through the Auth administrator interface and binds `reader_user_id` to the existing
Hestia user's exact Google-linked Auth UUID after verifying that identity through the
authorized Auth admin interface. A missing binding leaves the viewer unavailable. The
fixture owner and demo dwelling stay out of the reader's ordinary accounts.

The browser calls the read-only `navi_demo_expenses` RPC using the existing user session.
Navi continues to use the separate bearer endpoint. The function-specific gateway setting
allows the opaque bearer through so the handler can verify its SHA-256 digest before
connecting to Postgres. Other Edge Functions retain their gateway settings.

Before enabling the scope, run the synthetic CRUD and quota checks through an isolated
Supabase gateway. Also check that the reader can list demo rows through the browser RPC,
another signed-in identity receives `403`, and the unauthenticated role cannot execute
the RPC. Verify the deployed host and project association before using real hosting.
Provide the database URI and token digest to the function using project secrets and
deliver the plaintext bearer to Navi using its approved secret store. The viewer needs
only the existing Google sign-in. Never store either credential in source or use it in
the browser.

The release check can run the official self-hosted Envoy rules and Supabase Edge Runtime
against the disposable database. The test runtime serves only the Navi function. The
production project also needs a TLS connection with the restricted database login and a
separate reader binding. Keep the scope disabled until provisioning and verification
are complete.

[Provision and verify the pilot on a Mac](provision-navi-expenses.md).
