# Frontend — overview

_Date: 2026-11-28_
_Status: requires author review_

The Hestia web app: an Angular single-page app, deployed on Vercel, through which the owner
of a home manages its spaces, floor plans, elements, expenses, contracts and documents, and
reads indicators over all of them. It talks only to Supabase (database, storage and auth);
there is no server of our own. Signing in is Google through Supabase Auth.

## Do not

- Import one slice from another — promote to `kernel/` or `shared/` ([architecture.md](architecture.md#the-slice-invariant)).
- Filter by `user_id` and call it security — isolation is RLS only ([architecture.md](architecture.md#data-access-and-the-database)).
- Ship the Supabase `service_role` key, or any secret, to the browser ([architecture.md](architecture.md#data-access-and-the-database)).
- Call a service from a component, or subscribe to `dispatch()` ([conventions.md](conventions.md#state)).
- Hard-code a user-facing string ([conventions.md](conventions.md#i18n)).
- Put a raw colour in component styles, or a semantic colour in Tailwind ([conventions.md](conventions.md#styling)).
- Add `provideZoneChangeDetection`, or set `ChangeDetectionStrategy.Eager` ([conventions.md](conventions.md#code-shape)).
