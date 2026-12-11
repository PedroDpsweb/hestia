# Navi expenses pilot

_Date: 2026-12-11_
_Status: requires author review_

Navi manages standalone synthetic expenses attached directly to one designated demo
[dwelling](../../../specs/domain/glossary.md#places). The Supabase Edge Function accepts
`POST /functions/v1/navi-expenses` with `Authorization: Bearer <pilot token>` and a JSON
body of at most 4 KiB with `Content-Type: application/json`. The token is 32 random
bytes encoded as unpadded base64url. Other Hestia clients keep their existing interfaces. Mail import,
web sign-in, registration, and MCP are outside this pilot.

| `action` | Other input | Success body |
| --- | --- | --- |
| `create` | `expense` | `201` with the expense |
| `list` | Optional `after` (UUID cursor) | `200` with `items` (up to 20) and `next` (cursor or null) |
| `get` | `id` | `200` with the expense |
| `update` | `id`, partial `expense` | `200` with the expense |
| `delete` | `id` | `204` |
| `summary` | `month` (`YYYY-MM`) | `200` with `month` and `totals` |

An expense uses `kind`, `description`, `amount` (decimal string), `currency` (defaults to
`EUR`), `period_start`, `period_end`, and optional nullable `paid_on`. Dates use `YYYY-MM-DD`.
Responses also carry `id`. Descriptions are limited to 240 characters. Pilot currencies are
`EUR`, `USD`, and `GBP`. The monthly summary assigns each expense to the month of its
`period_start` and returns `kind`, `currency`, and decimal `amount` per group. Each currency
is summed independently.

The handler authenticates the opaque token against a configured SHA-256 digest before
connecting to Postgres. Operators provision a dedicated non-privileged database login and
bind it to one fixture owner and dwelling. Forced RLS enforces owner, dwelling, standalone
expenses, and the database switch. The grant starts disabled. Disabling the grant blocks new
admissions even with the current token. Rotating the digest revokes the old token.

The dedicated login atomically reserves one of 100 operations per UTC day before each
validated request, including a lookup that returns `404` or a write that fails after admission. Malformed requests and failed
authentication consume no quota. Foreign and missing resource IDs receive the same `404`.
Errors return `{"error":"<code>"}`. An invalid token receives `401`, a disabled or absent
grant `403`, oversize input `413`, and exhausted quota `429`.

[Run the local end-to-end demonstration](../recipes/demo-navi-expenses.md).

## Private mobile view

The authenticated Hestia route `/demo/navi-expenses` displays up to 20 recent demo expenses
and labels them as synthetic. The existing login preserves the deep link. The view is
read-only and uses the authenticated `navi_demo_expenses` RPC. The RPC has no resource
parameters and uses a read-only role subject to forced RLS. The same disabled-by-default
grant binds one verified Hestia account from the existing Google login by its Auth user ID.
Other accounts cannot read the demo. The separate fixture owner and dwelling keep demo
expenses out of the reader's ordinary dwellings and accounting.

PostgREST validates the caller's JWT and supplies its claims in a transaction-local
setting. The scope policy reads the authenticated subject from this setting. The
private projection runs as the restricted reader role and checks for a scope row visible
under that policy. This keeps authorization inside RLS and works with the Auth schema
privileges provided by hosted Supabase.
