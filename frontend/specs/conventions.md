# Frontend — conventions

_Date: 2026-11-28_
_Status: requires author review_

What new code in `frontend/` looks like. The full rationale of the slice pattern is in
[../../specs/guide.md](../../specs/guide.md) Part II; this file holds the rules.

## Code shape

- Standalone only, no NgModules. Generate with `ng generate`; the schematics are set to SCSS,
  `OnPush` and no spec file. File names follow the CLI (`shell.ts`, class `Shell`, no
  `Component` suffix); template and styles always in their own files.
- Each component declares its own `imports`.
- `OnPush` is the framework default, so components do not declare `changeDetection`. Never
  set `ChangeDetectionStrategy.Eager`, and never add `provideZoneChangeDetection`.
- `input()` / `output()` / `inject()`; built-in control flow (`@if`, `@for`, `@switch`).
- Selector prefix `app` for the whole app (`app-shell`, `appAutofocus`), enforced by
  angular-eslint.
- Across a folder boundary import through an alias; inside your own folder import relatively.

## Naming

- English for all code, comments, database tables and columns, NGXS state names and i18n
  keys.
- No abbreviations; single letters only as short loop indices. Booleans start with `is`,
  `has` or `can`. No `I` prefix on interfaces.
- Every identifier names its glossary concept
  ([../../specs/domain/glossary.md](../../specs/domain/glossary.md)).

## State

One four-file set per domain or subdomain:

| File           | Holds                                                           |
| -------------- | --------------------------------------------------------------- |
| `x.state.ts`   | `XStateModel`, `INITIAL_X_STATE`, pure state helpers            |
| `x.store.ts`   | `@State` class `XStore`, state name `x`, the `@Action` handlers |
| `x.actions.ts` | action classes, `static readonly type = '[X] Verb noun'`        |
| `x.query.ts`   | `XQuery` with memoized `createSelector` statics                 |

- Components only dispatch and `selectSignal`. They never call services and never subscribe
  to `dispatch()`; to react to an action they use the `Actions` stream.
- Services are called only from `@Action` handlers, with `async`/`await` against Supabase.
- Every failing handler leaves the state consistent: it clears `isLoading` and sets `error`
  to the raw error message.
- Derived selectors are built over the narrowest selectors, never over the whole store.
- Kernel stores register in `provideStore()`; slice stores in their route's `providers` via
  `provideStates()`.
- A kernel domain without state has no providers file.
- Guards are `CanActivateFn`: cross-cutting in `kernel/{domain}/guards/`, slice-private in
  `internal/guards/`.

## Forms

Reactive forms with `FormBuilder.nonNullable`. On an invalid submit, mark all controls as
touched. Empty optional fields are sent as `undefined`, never `''`. Selects emit a typed value
through `selectionChange`; never read values from the DOM.

## i18n

- No user-facing literal in templates or TypeScript.
- Global strings in `public/assets/i18n/{lang}.json`; a slice's strings in
  `public/assets/i18n/{scope}/{lang}.json`, one scope per slice, provided on the slice route.
- Keys are `{scope}.{page}.{element}` in camelCase segments (`shell.topbar.signOut`).
- `en.json` is the source of truth for keys; `es.json` translates it. `es` is the default and
  fallback language.
- Business data and backend error messages render raw. Status values stay code values; only
  their labels are keyed. Interpolate parameters, never concatenate sentences.
- `src/kernel/language/translations.spec.ts` fails when any language misses or adds a key in
  any scope.

## Styling

- Colours only through tokens: Material system tokens (`--mat-sys-*`) or the app's own
  `--hestia-*` properties from `styles/tokens.scss`. No raw hex in component styles.
- No `::ng-deep` and no `.mat-*` selectors in component styles; component tokens are set in
  `styles/theme.scss`.
- Tailwind only for layout, spacing and responsive utilities — never for colour.

## Supabase

- Isolation is RLS only; a client-side `user_id` filter is a convenience, never security.
- Never put the `service_role` key, or any secret, in frontend code or environment files.
- Tables: `uuid` primary keys, `user_id`, `created_at`, a composite foreign key
  `(parent_id, user_id)` to every owned parent, RLS enabled and forced, grants to
  `authenticated` only. Create-or-update uses `upsert`.
- Change `db/schema.sql`, rebuild with `db/reset.sql` + `db/schema.sql`, and run
  `db/verify.sql`; extend `verify.sql` for every new table.

## Testing

- Specs live next to the file they test. Test behaviour, not implementation.
- Always test `@Action` handlers, selectors and pure functions. Test a component only when it
  decides something (dispatches, branches, builds a form); purely presentational components
  get no test.
- Fake services at the store boundary with `vi.fn()`; build fixtures with the builders in
  `src/test/builders/` (`aSignedInUser()`).
- Security invariants (sanitising, RLS assumptions) are always tested.
