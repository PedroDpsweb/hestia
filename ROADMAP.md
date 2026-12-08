# Roadmap

_Date: 2026-12-08_
_Status: requires author review_

Hestia turns a home's floor plan into the place where everything about the home lives: what
is in each room, what the home costs, which contracts keep it running, and the papers that
prove it — with indicators that make the whole picture readable at a glance. v1 serves one
owner with multiple dwellings; the space tree is built to grow to a building and a town.

Stack: Angular · NGXS · Angular Material · Tailwind · Transloco · Supabase · Vercel.

| Phase | Area | State |
|---|---|---|
| 0 | Foundations | complete |
| 1 | Sign-in and spaces | complete |
| 2 | Economy | in review |
| 3 | Floor plan and elements | not started |
| 4 | Documents | not started |
| 5 | Contracts and indicators | not started |

## Phase 0 — Foundations

- [x] Repository, toolchain pins, security settings for the package manager
- [x] Angular app scaffold with kernel (`app`, `supabase`, `auth`, `language`), shell, theme
- [x] Lint with the slice-boundary rule, formatting, unit tests
- [x] Database schema with RLS, reset and verification scripts
- [x] Specs, agent files, spec checks and pre-commit hook
- [x] Supabase project created, anonymous sign-ins enabled (temporary), schema applied,
      verification run
- [x] Vercel project created and first deploy

## Phase 1 — Sign-in and spaces

- [x] Google provider enabled in Supabase; successful sign-in confirmed
- [x] Sign-in page and `authGuard` on the shell
- [x] Remove the frontend anonymous-entry workaround (frontend `architecture.md` → Auth)
- [x] Disable anonymous sign-ins in Supabase Auth settings
- [x] Manage dwellings with an optional cadastral reference
- [x] Manage rooms on the main floor of each dwelling
- [x] Manage additional floors
- [x] Validate dwelling and room detail navigation

## Phase 2 — Economy

- [x] Economy mode with a monthly or annual total invoiced across dwellings
- [x] Owner-named expense groups per dwelling
- [x] Upload and download invoice PDFs, with optional editable invoice details

## Phase 3 — Floor plan and elements

- [ ] Attach a plan or sketch to a floor
- [ ] Place rooms and elements on the plan
- [ ] Element types: light point (with bulb data), water point, shutoff valve, appliance

## Phase 4 — Documents

- [ ] Attach files to spaces, elements, contracts and expenses
- [ ] Preview stored documents safely

## Phase 5 — Contracts and indicators

- [ ] Contracts per space: insurance, electricity, gas, internet, water; renewal dates
- [ ] Expenses per space and period, optionally under a contract; taxes such as the IBI
- [ ] Cost per space and period, by expense kind
- [ ] Upcoming contract renewals
- [ ] Element inventory per room

## Future (out of v1)

- Buildings and towns above dwellings
- Shared access to a space (membership)
- Renovations
- Automation
