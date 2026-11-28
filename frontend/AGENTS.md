# Hestia frontend

The Angular single-page app. Vertical slices under `src/app/features/`, shared kernel under
`src/kernel/`, app shell under `src/layout/`.

## Commands

Run in `frontend/` with the Node version from `../.nvmrc` and Corepack enabled.

| Command                             | Does                                      |
| ----------------------------------- | ----------------------------------------- |
| `pnpm install --frozen-lockfile`    | install exactly the lockfile              |
| `pnpm start`                        | dev server on http://localhost:4200       |
| `pnpm build`                        | production build to `dist/hestia/browser` |
| `pnpm test`                         | all unit tests, once                      |
| `pnpm lint`                         | ESLint, including the slice-boundary rule |
| `pnpm format` / `pnpm format:check` | Prettier write / check                    |

## Invariants

- A slice never imports another slice; kernel, shared and layout never import a slice.
- Components dispatch and select; only `@Action` handlers call services.
- Slice stores register in their route; kernel stores in `provideStore()`.
- No user-facing literal outside `public/assets/i18n/`; `en.json` defines the keys.
- No raw colours in component styles; Tailwind never for colour.
- Never `provideZoneChangeDetection`, never `ChangeDetectionStrategy.Eager`.
- Exact dependency pins; never `--force` or relaxed peer resolution.

## Reading order

[specs/overview.md](specs/overview.md) → [specs/architecture.md](specs/architecture.md) →
[specs/conventions.md](specs/conventions.md). Vocabulary:
[../specs/domain/glossary.md](../specs/domain/glossary.md).

| Change                                          | File                        |
| ----------------------------------------------- | --------------------------- |
| New pattern for new code                        | `specs/conventions.md`      |
| Library, folder model, alias, wiring            | `specs/architecture.md`     |
| Slice internals (only past the selectivity bar) | `specs/features/{slice}.md` |
