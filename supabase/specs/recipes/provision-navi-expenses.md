# Provision and verify the Navi pilot from a Mac

_Date: 2026-12-11_
_Status: requires author review_

The operator runs the helper from the Hestia checkout using Python 3 and Supabase CLI 3.6
or later, already signed in as the Hestia project administrator. The helper targets only
the Hestia project and applies only the two pilot migrations. It reserves a 15-minute
verification window in Postgres. The persistent switch stays off.

The CLI receives SQL and secret configuration over stdin. The helper generates the
password of the restricted role and a one-time bearer in memory. PostgreSQL receives a
SCRAM verifier. Supabase's secret store receives the database URI and the bearer digest.
The browser uses the existing Hestia login. The helper asks the operator to identify the
existing Google account locally and confirm the synthetic marker displayed by the app.

Normal completion or error closes the window and revokes the temporary credentials.
If the computer disconnects, Postgres policies expire the window independently. The
temporary token cannot be used to enable persistent access. Persistent provisioning
requires an approved credential store that Navi itself can access. A personal macOS
Keychain only serves the local operator.

From the repository root run:

```sh
python3 scripts/provision_navi_expenses.py --verify-hestia
```

Enter the email address of your existing Hestia Google account in the terminal.
When the browser opens, sign in as usual and copy the eight-character code from
the synthetic EUR 23.45 expense into the terminal. The helper checks the update
and monthly summary, waits for your confirmation and then checks deletion and
the closed gate. Afterward the browser no longer shows the temporary expenses.

The helper requires no Docker installation on the Mac. It uses only the linked
account's authorized CLI context and targets the project explicitly without
changing the current CLI link. It will stop if pilot secrets already exist. If a
previous run was interrupted and its reservation has expired, use:

```sh
python3 scripts/provision_navi_expenses.py --cleanup-expired-hestia
```

Cleanup rejects an active reservation and any different dwelling or active
persistent scope. It removes only this helper's temporary credential names and
synthetic verification rows. Rerun `--verify-hestia` after cleanup if needed.

## Update an already provisioned reader

For an installation that already has the original pilot migration and the verification
window, apply only the additive [reader migration](../../../db/migrations/20261211140000_navi_reader_use_verified_jwt.sql).
It changes the scope policy and replaces the projection without changing its owner,
privileges, scope rows, verification deadline, login, or function secrets.

```sh
supabase db query --remote=yjmbaqjntcnqmjtcaqif \
  --file db/migrations/20261211140000_navi_reader_use_verified_jwt.sql --yes
```

If the verification helper is still waiting and its window is open, refresh the existing
signed-in demo page and enter the displayed code in the same terminal. If the window
ended, allow the previous helper to finish cleanup before starting a new verification.
The migration needs no frontend or Edge Function deployment.

The local regression test reproduces the hosted Auth schema ownership and the old
`42501` error. Run it from the repository root:

```sh
deno run --allow-read --allow-run=docker,deno --allow-net=127.0.0.1 scripts/demo_navi_expenses.ts
```
