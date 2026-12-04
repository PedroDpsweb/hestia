# Frontend — architecture

_Date: 2026-12-04_
_Status: requires author review_

How the Hestia app is wired. The pattern itself (Vertical Slice Architecture with a Shared
Kernel, guided by Screaming Architecture) is described in
[../../specs/guide.md](../../specs/guide.md) Part II; this file records how this app applies
it and what it adds.

## Folder model

```
src/
├── app/               app.ts, app.config.ts (all global wiring), app.routes.ts
│   └── features/      one folder per business capability
├── kernel/
│   ├── app/           ENVIRONMENT token and the Environment model
│   ├── supabase/      SupabaseService: the one Supabase client
│   ├── auth/          AuthStore + AuthService: the signed-in owner
│   └── language/      LanguageStore + LanguageService + TranslationLoader
├── layout/
│   ├── shell/         the signed-in shell: top bar, language switch and child route outlet
│   └── sign-in/       the public Google sign-in page
├── shared/            appears with its first component
├── styles/            tokens.scss → theme.scss → styles.scss (the only global entry)
├── environments/      environment.ts (production) and environment.development.ts
└── test/builders/     fixture builders
```

### The slice invariant

A slice never imports another slice, and `kernel/`, `shared/` and `layout/` never import a
slice. `eslint-plugin-boundaries` enforces both with the `boundaries/dependencies` rule in
`eslint.config.mjs`; it resolves the `@app/*`-style aliases through
`eslint-import-resolver-typescript`, so relative and aliased imports are both caught.

### Path aliases

Declared in `tsconfig.json` `paths`, without `baseUrl`: `@app/*`, `@kernel/*`, `@shared/*`,
`@layout/*`, `@env/*`, `@test/*`, each mapping to the folder of the same name under `src/`.

## Kernel domains and their direction

| Domain     | Depends on | Registered                                |
| ---------- | ---------- | ----------------------------------------- |
| `app`      | —          | `ENVIRONMENT` provided in `app.config.ts` |
| `supabase` | `app`      | `providedIn: 'root'`, no state            |
| `auth`     | `supabase` | `AuthStore` in `provideStore()`           |
| `language` | Transloco  | `LanguageStore` in `provideStore()`       |

The direction is one-way: `auth` → `supabase` → `app`. `language` depends on no other domain.

## Bootstrap

`app.config.ts` holds every global provider: browser error listeners, the router with
component input binding, `HttpClient` with `fetch`, Transloco, and `provideStore()` with the
kernel stores, the router plugin, and the logger and devtools plugins disabled in production.
An app initializer dispatches `RestoreLanguage` and `RestoreSession` and waits for both, so
the first navigation already has the owner's language and session state.

The app is zoneless and every component is `OnPush`: both are the defaults of the pinned
Angular, so neither appears in code.

## Routing

`app.routes.ts` carga de forma diferida `SignIn` y el shell protegido. Debajo del shell,
`/` carga una portada independiente y `/dwellings` carga las rutas y el estado del
[slice de viviendas](features/dwellings.md). La portada consulta si existe alguna vivienda
y muestra el saludo y el acceso al alta si la consulta confirma que la lista está vacía.
No carga el CRUD. El enlace de la barra, el acceso directo y la recarga resuelven
`/dwellings` en la misma pantalla. Las rutas desconocidas redirigen a `/`.

The Google sign-in button uses a dark petrol background (`#155e63`) and white text.

## Auth and session lifetime

Supabase Auth owns the session. `SupabaseService` creates the client with the PKCE flow,
session persistence and session detection in the URL, so the Google redirect lands on the app
origin and the client completes the sign-in itself. `AuthStore` keeps only the signed-in
owner as a `SignedInUser`; when no session exists, `RestoreSession` leaves the user signed out.
After restoring, the store follows the client's auth-state changes through
`AuthService.onUserChange`, so token refreshes and sign-outs in other tabs reach the store.
Si una visita sin sesión solicita `/dwellings`, `authGuard` conserva el destino al enviar
a `/sign-in`. Al pulsar el botón de Google, se guarda ese destino en la sesión de la pestaña.
El callback PKCE conserva el origen configurado. Al regresar con sesión, se consume una sola
vez el destino validado y se abre Viviendas. Un inicio normal termina en `/`. Solo se aceptan
`/dwellings` y `/dwellings?add=true` como destinos explícitos. Los externos, ambiguos o
desconocidos vuelven a `/`.

There is no auth interceptor: `supabase-js` attaches the token to its own requests. Automatic
anonymous sign-in is not used, and sessions marked anonymous are treated as signed out. Also
disable "Allow anonymous sign-ins" in the Supabase Auth settings; existing anonymous users are
not migrated by this change.

## Data access and the database

All data goes through `SupabaseService.client`; stores call it with `async`/`await`.

`db/schema.sql` is the database. Every table carries `user_id` (defaulting to `auth.uid()`),
and isolation is enforced only by RLS: one policy per table limits every operation to
`user_id = auth.uid()`, and `anon` has no grant at all. Child tables reference their parent
through a composite foreign key `(parent_id, user_id)`, because foreign-key checks bypass
RLS — without it a row could point at another owner's row. Files live in the private
`documents` storage bucket under `{user_id}/…`, and a storage policy limits each owner to
their own folder. `db/verify.sql` proves all of this as the non-bypass roles.

The browser holds only the Supabase URL and the publishable key, both public by design.

## i18n

Transloco loads `public/assets/i18n/{lang}.json` through `TranslationLoader`; a slice's
scoped file is `public/assets/i18n/{scope}/{lang}.json`. Languages are `es` (default and
fallback) and `en`. `LanguageService` applies a language to Transloco and to the document's
`lang` attribute, and remembers it in `localStorage`; on start the remembered language wins,
then the first supported browser language, then `es`.

## Theming

`styles/tokens.scss` defines the app's custom properties, `styles/theme.scss` applies the
Angular Material M3 theme once on `html` (light and dark through `color-scheme`), and
`styles/styles.scss` is the only global entry. Tailwind is wired through PostCSS
(`.postcssrc.json`) and loaded with `@use 'tailwindcss'` from the Sass entry.

## Testing

Vitest through the Angular unit-test builder, in a Node environment with `jsdom`.
`vitest.config.mts` adds only `passWithNoTests`. Spec files get Node types so the
translation-parity test can read the translation files from disk.

## Deploy

Vercel, with `frontend/` as the project root. `vercel.json` sets the install and build
commands, the SPA rewrite and the security headers, including the CSP. Production builds keep
critical-CSS inlining off, because it injects an inline `onload` handler that the CSP's
`script-src 'self'` blocks.

## Versions

The only place in the corpus a version number appears. All pins are exact.

| Package                                                                              | Version | Licence    |
| ------------------------------------------------------------------------------------ | ------- | ---------- |
| Node (`.nvmrc`, `engines`)                                                           | 26.13.1 | MIT        |
| pnpm (`packageManager`)                                                              | 12.23.0 | MIT        |
| Corepack (installed globally; Node no longer bundles it)                             | 0.36.0  | MIT        |
| `@angular/core`, `common`, `compiler`, `forms`, `platform-browser`, `router`         | 22.3.0  | MIT        |
| `@angular/build`, `@angular/cli`, `@angular/compiler-cli`                            | 22.3.0  | MIT        |
| `@angular/material`, `@angular/cdk`                                                  | 22.3.0  | MIT        |
| `@ngxs/store`, `@ngxs/logger-plugin`, `@ngxs/devtools-plugin`, `@ngxs/router-plugin` | 22.0.0  | MIT        |
| `@jsverse/transloco`                                                                 | 8.4.0   | MIT        |
| `@supabase/supabase-js`                                                              | 2.119.2 | MIT        |
| `rxjs`                                                                               | 7.8.2   | Apache-2.0 |
| `tslib`                                                                              | 2.9.1   | 0BSD       |
| `typescript`                                                                         | 6.0.3   | Apache-2.0 |
| `tailwindcss`, `@tailwindcss/postcss`                                                | 4.3.5   | MIT        |
| `postcss`                                                                            | 8.5.33  | MIT        |
| `vitest`                                                                             | 5.1.2   | MIT        |
| `jsdom`                                                                              | 31.0.1  | MIT        |
| `@types/node`                                                                        | 26.6.10 | MIT        |
| `eslint`                                                                             | 10.15.0 | MIT        |
| `@eslint/js`                                                                         | 10.0.1  | MIT        |
| `angular-eslint`                                                                     | 22.8.0  | MIT        |
| `typescript-eslint`                                                                  | 8.74.0  | MIT        |
| `eslint-plugin-boundaries`                                                           | 7.4.5   | MIT        |
| `eslint-import-resolver-typescript`                                                  | 4.4.5   | ISC        |
| `eslint-config-prettier`                                                             | 10.1.8  | MIT        |
| `prettier`                                                                           | 3.10.1  | MIT        |

## Known issues

- The production build warns that the initial bundle exceeds the 500 kB budget, mostly
  because of `supabase-js`. The budget is unchanged until the owner decides.
- `pnpm peers check` reports `@emnapi/core` and `@emnapi/runtime` mismatches inside the
  WebAssembly fallback bindings that `@angular/build` pulls in (`@oxc-parser`, `rolldown`).
  They are unused on native platforms and outside our direct dependencies.

## Architecture decisions

- **TypeScript stays on 6.0.** The pinned Angular and `typescript-eslint` accept
  `>=6.0 <6.1`; the registry's latest TypeScript major is not supported yet.
- **No `.npmrc`.** The pinned pnpm reads only auth and registry settings from it; every
  setting the security baseline asks for lives in `pnpm-workspace.yaml`.
- **Environment values are committed.** The Supabase URL and publishable key are public and
  RLS is the security boundary, so `environments/*.ts` carry them instead of a build-time
  secret injection.
