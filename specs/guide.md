# Project Structure Guide — Specs & Frontend Architecture

_Date: 2026-09-03_
_Status: requires author review_

How this project organizes its documentation and its frontend code. Two independent halves:

- **Part I — Specs.** Where specs live, what format they take, how they are split, and how
  they stay accurate. Stack-agnostic.
- **Part II — Frontend architecture.** Vertical Slice Architecture with a Shared Kernel,
  guided by Screaming Architecture. Reference stack: **Angular · NgXs** — standalone,
  zoneless, zero NgModules. No versions are pinned; see Part II, "Versions".

**Who this is for.** Personal projects owned and developed by **one person**, working with
coding agents. There is no team: the author is the only human reviewer, the only owner, and
the only one who confirms a spec. Agents write and update specs; the author validates them.
Commits go straight to the main branch or through the author's own pull requests — nothing
here assumes a review queue.

Read Part I once, when the repo is created. Consult Part II every time a slice is created.

---

# Part I — Specs

## 1. What the corpus is for

A written model of what the system does and why, shared by the author and every coding
agent that works on the project. It survives only if it is designed against its own failure modes:

| Principle | The failure it prevents |
|---|---|
| **Selective** — only non-derivable complexity gets a spec | A corpus so large that nothing in it is trusted |
| **Light** — small files, one fact in one place | Copies that drift apart until neither is authoritative |
| **Dynamic** — the spec ships in the commit that changes behaviour | Docs describing last quarter's system |
| **Located** — technical specs sit next to the code they describe | A `docs/` folder nobody opens |
| **Portable** — navigable by walking directories | Knowledge locked in one tool or one person's head |

> The rule that carries the other five: **a stale spec is worse than no spec.** Optimize
> for a corpus people trust, not for coverage.

---

## 2. Where specs live

```
project/
├── AGENTS.md                       ← agent entrypoint: orientation, rules, commands (~40 lines)
├── CLAUDE.md                       ← one line: @AGENTS.md — see "One entry point, several harnesses"
├── README.md                       ← human entrypoint: what this is, how to run it
├── .plans/                         ← temporary per-change plans — never specs, see §10
├── specs/                          ← SHARED domain — the vocabulary of the product
│   ├── README.md                   ←   index + the where-does-this-change-go table
│   ├── guide.md                    ←   this document, adapted
│   ├── decisions/                  ←   append-only decision log, see §5
│   └── domain/
│       ├── glossary.md             ←   the product's vocabulary. Write this first.
│       └── {concept}.md            ←   one file per business concept
│
├── backend/
│   ├── AGENTS.md                   ← area entrypoint: reading order, critical rules
│   ├── CLAUDE.md                   ← @AGENTS.md
│   └── specs/
│       ├── README.md
│       ├── overview.md             ← what this area is, in one paragraph + what NOT to do
│       ├── architecture.md         ← how it is wired
│       ├── conventions.md          ← what new code looks like
│       ├── recipes/                ← procedural how-to, end to end
│       ├── features/               ← per-unit specs — SELECTIVE, see §8
│       └── contracts/              ← wire boundaries with other services
│
└── frontend/
    ├── AGENTS.md
    ├── CLAUDE.md                   ← @AGENTS.md
    └── specs/
        ├── README.md
        ├── overview.md
        ├── architecture.md
        ├── conventions.md
        ├── recipes/
        └── features/               ← one spec per vertical slice — SELECTIVE
```

Two rules explain that whole tree:

1. **Domain knowledge is shared; technical detail is local.** What an *order* is belongs to
   `specs/domain/`, because both sides of the wire need the same definition. How the
   frontend stores orders belongs to `frontend/specs/`.
2. **A technical spec lives in the same directory tree as the code it describes.** It is
   found by whoever is editing that code, and it moves when the code moves.

### The always-loaded layer

The agent entry files are loaded **automatically**, without the agent asking for them — the
root one at the start of every session, and, depending on the harness, the ones in the
directories it works in. Exactly which files and when is harness-dependent (next
subsection), so assume every line in them is paid for on every task. That makes them
expensive. Keep `AGENTS.md` a **router**, not a manual: it says what the area is, names the
commands, states the non-negotiable rules, and points at specs. It never duplicates them.

Everything under `specs/` is read **on demand**. That is what lets those files be thorough.

### One entry point, several harnesses

Coding-agent harnesses do not agree on which instruction file they load. The project must
work with any of them, so it has **one canonical entry point, `AGENTS.md`**, and bridges to
the rest:

- **Codex, OpenCode and most other harnesses read `AGENTS.md`.** Which directories they
  pick it up from varies by harness.
- **Claude Code reads `CLAUDE.md`**: the root one (and any above it) at session start,
  subdirectory ones when it works in that directory. It supports `@path` imports.

**The bridge:** in every directory that has an `AGENTS.md`, add a `CLAUDE.md` whose whole
content is one line:

```markdown
@AGENTS.md
```

An import, not a symlink: it is portable across operating systems and survives git on
Windows. **Never put content in `CLAUDE.md`** — only the import. The moment it holds a rule
of its own, the project has two entry points that drift, and each harness sees a different
project.

---

## 3. How specs are split — the seven kinds

This is the part people get wrong. Seven kinds, each answering exactly one question. Writing
the right content in the wrong kind is the most common cause of drift.

| Kind | Answers | Lives in | Granularity |
|---|---|---|---|
| **Domain** | "What does this business concept mean?" | `specs/domain/{concept}.md` | one per concept |
| **Overview** | "What is this area? What must I not do here?" | `{area}/specs/overview.md` | one per area |
| **Architecture** | "How is this area *wired*?" | `{area}/specs/architecture.md` | one, split by theme when large |
| **Conventions** | "What does *new code* look like?" | `{area}/specs/conventions.md` | one, split by theme when large |
| **Recipes** | "How do I do X, end to end?" | `{area}/specs/recipes/{task}.md` | one per procedure |
| **Unit** | "What does this slice/module own that the code can't tell me?" | `{area}/specs/features/{unit}.md` | one per unit, **selective** |
| **Contract** | "What is the wire format at boundary X?" | `{area}/specs/contracts/{boundary}.md` | one per boundary |

### Architecture vs conventions — the distinction that matters

Half of all misfiled content is one of these two mistaken for the other.

- **Architecture is wiring.** Decisions already made and now structural: the folder model,
  the state library, path aliases, how routes lazy-load, how theming cascades. It describes
  **the system that exists**.
- **Conventions are the rules for the next line of code.** Naming, component shape, state
  patterns, test placement, anti-patterns. It describes **the code you are about to write**.

The test: *does a newcomer read this to understand the app, or to write in it?* Understand
→ architecture. Write → conventions.

A new pattern is a **convention**, not architecture — and never the `AGENTS.md`, which only
points at it.

### Where each change goes

| Change | File |
|---|---|
| Business concept, or its vocabulary | `specs/domain/{concept}.md` |
| New pattern for new code | `{area}/specs/conventions.md` |
| Structural decision (library, folder model, alias) | `{area}/specs/architecture.md` |
| Cross-service boundary | `{area}/specs/contracts/{boundary}.md` — units *link* to it |
| Unit internals | `{area}/specs/features/{unit}.md` |
| A procedure that will be run again | `{area}/specs/recipes/{task}.md` |

When a change spans domain and technical, **both** specs are updated in the same commit.

### Splitting a large file

Start with one `architecture.md` and one `conventions.md` per area. Split into a folder
(`architecture/routing.md`, `architecture/auth.md`, …) only when the single file crosses
~1000 lines **or** edits from unrelated features keep colliding in it (parallel agent
sessions, conflicting branches). Split because of observed pain, never in anticipation of
it. This ~1000-line threshold is for architecture and conventions files; unit specs have
their own, smaller budget (§5).

---

## 4. Format — the status header

Every spec file carries a dated header immediately below the title, in this canonical
order:

```markdown
_Date: YYYY-MM-DD_
_Validated: YYYY-MM-DD_
_Status: requires author review | active_
```

Write it in that order; the header check (§11) is order-tolerant, so a swapped line is never
a failure.

Two dates, because they answer two different questions and they diverge:

- **`_Date:`** — when the content last changed **in substance**: behaviour, meaning, a rule,
  a decision. A typo fix, a reworded sentence or a repaired link does not move it.
- **`_Validated:`** — when the author last confirmed the content against the code. Only a
  validation act moves it, and it may sit later than `_Date` — a file confirmed today that
  last changed a month ago is simply fresh.

Two states, deliberately not more:

| Status | Meaning |
|---|---|
| `requires author review` | Written or updated — typically by an agent — and not yet confirmed by the author. Carries **no** `_Validated:` line, because it never was. |
| `active` | Confirmed accurate by the author **as of `_Validated:`** — which it must carry. |

**Editing a spec does not reset its status.** A substantive edit pushes `_Date` past
`_Validated`, and that gap *is* the staleness signal: visible to any reader, reportable by a
script, cheap enough that nobody skips it. Re-validating stamps `_Validated` and closes the
gap.

Finer-grained state machines buy nothing: *never validated* is the absence of
`_Validated:`, and *validated then modified* is `_Date` later than `_Validated`. Both are
mechanical, so a script can check them.

### Review policy

`active` requires that **the author** has reviewed and confirmed the content. **In-session
review with the author counts** — the author doing a line-by-line pass with the agent before
the commit meets the bar. A separate review round trip is not required; demanding one just
means everything stays `requires author review` forever, and then the status means nothing.
An agent never moves a file to `active` on its own.

`active` does **not** mean bug-free. When an error turns up later: fix it, bump `_Date`. The
status only drops back when the author has lost confidence in the file as a whole.

---

## 5. Format — the templates

### Unit spec

The tail order is fixed (`Cross-cutting consumption` → `External dependencies` →
`Known issues` → `Architecture decisions` → `Open questions`). The body varies by unit.

```markdown
# `{unit-name}` — technical detail
_Date: YYYY-MM-DD_
_Validated: YYYY-MM-DD_
_Status: active_

(Intro: what the unit owns, in business terms. 2–3 sentences.)

## Sub-features
(Each page or screen it exposes: name, type, main components, route.)

## State
(Every store class it owns: class name, state name, what it owns, folder.)

## Services
(API services and domain-logic services. Distinguish the two groups.)

## Routes
(Paths, guards, providers.)

## Internal surprises          (only if any)
(Non-standard pieces in `internal/` — adapters/, factory/, validators/ — and WHY.)

## <Execution-specific>        (content-driven; e.g. "Editor architecture")
(What this unit does that fits nowhere else. Most non-trivial units need at least one.)

## Cross-cutting consumption
(Which kernel and shared modules it consumes. Documented exceptions to the slice rule.)

## External dependencies
(Third-party libraries, with WHY.)

## Known issues
(Tech debt, gotchas, footguns. Point to file:line where possible.)

## Architecture decisions
(Current decisions and their rationale. Superseded ones move to the decision log.)

## Open questions
(Genuinely undecided. Not a to-do list.)
```

### Overview

One per area, short enough to read in a minute:

```markdown
# {Area} — overview
_Date: YYYY-MM-DD_
_Status: requires author review_

(What this area is and who uses it, in one paragraph.)

## Do not
(The handful of things that look reasonable here and are wrong. One line each, with the
spec that explains why.)
```

### Rules for every spec file

- **Status header always present.** `_Validated:` on `active` files only.
- **Empty sections are removed**, not left as `N/A` stubs.
- **`Known issues` before `Open questions`.** Always.
- **Present tense only. A spec is not a changelog.** No struck-through entries, no
  `RESOLVED` tags, no pull-request references, no "fixed on 12 June". History is git's job.
- **Record only the non-obvious.** If a reader gets it from the code in thirty seconds, it
  does not belong here. Rationale goes under an explicit `## Architecture decisions`
  heading, not scattered through prose.
- **No comparative mentions of other units.** Mention another unit only when it is
  *structural* (a real import or deliberate coupling) or *a pointer to a single source of
  truth*. Comparative framing ("unlike X", "cleaner than Y") ages badly: the moment X
  changes, the line is a misleading fossil. If your unit is free of some debt, say nothing —
  silence in `Known issues` is itself the signal.
- **Unit spec size budget: ~300 lines, and no `##` section over ~10 `###` sub-blocks.** The
  line count is the weak signal; the sub-block count is the real one — a section listing ten
  independent units means the file carries several subsystems, and every reader loads all
  of them to consult one. **Both must trip together** before a file counts as oversized;
  either alone produces false positives. When both trip, the escalation is §9 — split the
  subsystems out. **The budget signals *split*, never *shrink*:** dropping load-bearing
  content to get under a line count is never the fix. Architecture and conventions files
  are not held to it; they use the ~1000-line threshold in §3.

### Language

Code is always English: identifiers, comments, database tables and columns, NgXs state
names and i18n keys. Spec prose — everything under `specs/`, the glossary and `ROADMAP.md`
— is written in Spanish in these personal projects. What stays exactly as this guide writes
it, because the header check (§11) and the templates match it literally: header field names
and status values, the markers (§7), and the template section headings. Code, paths and
commands quoted inside a spec stay as they are, and the copy of this guide in
`specs/guide.md` stays in English. The glossary is the bridge: each entry gives the Spanish
business term and the English identifier used in code and in the database.

### Decision log

A spec's `## Architecture decisions` section is the **current summary**: the decisions in
force, each with its rationale. When a decision is replaced, the spec states the new one in
present tense and the old one moves to an append-only log, so the reasoning that was tried
and abandoned is not lost:

```markdown
# 0007 — Orders list paginates on the server
_Date: YYYY-MM-DD_
_Status: superseded by 0012_

## Context
(What forced a decision. Two or three sentences.)

## Decision
(What was decided.)

## Consequences
(What it costs and what it enables.)
```

Files live in `specs/decisions/NNNN-title.md`, numbered in order and never edited after the
fact except to set `superseded by NNNN`. Their status vocabulary is their own — `accepted` or
`superseded by NNNN` — and the header check accepts it in that folder only. Log a decision when it is replaced, or when it is
big enough that its context would not fit in a spec bullet — not every choice.

---

## 6. A complete spec, filled in

The template above, applied to a small real slice. This is what "good" looks like — short,
present tense, and it tells you only what the code cannot.

```markdown
# `orders` — technical detail
_Date: 2026-09-03_
_Validated: 2026-09-03_
_Status: active_

Owns the order lifecycle from the customer's side: browsing their own orders, opening one,
and cancelling it while it is still cancellable. Fulfilment and refunds belong to the
back-office area and are not part of this slice.

## Sub-features
| Sub-feature | Type | Main component | Route |
|---|---|---|---|
| Order list | paginated table | `OrderList` | `/orders` |
| Order detail | read-only detail + cancel action | `OrderDetail` | `/orders/:id` |

## State
| Class | State name | Owns |
|---|---|---|
| `OrdersStore` | `orders` | The paginated list, its filter, and the loading flag |
| `OrderDetailStore` | `orderDetail` | The currently open order, and the cancel request's status |

## Services
- `OrdersService` (`internal/services/`) — HTTP. `list()`, `getById()`, `cancel()`.
- No domain-logic services: cancellability is a server-computed field, deliberately not
  recomputed on the client.

## Routes
`/orders` is registered lazily from `app.routes.ts` and guarded by `authGuard`.
`orderDetailGuard` loads the order before the detail route activates, so the component
never renders an empty state.

## Cross-cutting consumption
- `@kernel/profile` — `ProfileQuery.customerId` scopes the list request; the route carries
  no customer parameter.
- `@shared/components/data-table` — the list table.

## External dependencies
None beyond the shared UI library.

## Known issues
- Cancelling refetches the whole list instead of patching the one row
  (`internal/store/orders/orders.store.ts:74`). Correct but wasteful on large pages.

## Architecture decisions
- **Cancellability is not computed client-side.** The server returns `isCancellable`
  because the rule depends on fulfilment state the client never sees. Duplicating it here
  would produce a UI that disagrees with the API.
```

Notice what is **absent**: no description of what an NgXs state is, no list of the files
in the folder, no restating of the conventions. Those live in `conventions.md` and in the
code. The spec spends its words on the cancellability decision and the wasteful refetch —
the two things a reader could not have worked out alone.

---

## 7. Markers

Two inline markers, written in plain prose (never inside backticks — tooling that strips
code spans will skip a backticked marker, and a reader reads it as the spec *quoting* the
convention). The headings below show the format; the example shows the usage.

### `[INFERRED — confirm]`

Deduced from reading the code; no explicit source of truth, may be wrong. The author
verifies and either removes the marker or corrects the content.

> Example: Retry on a failed payment is capped at three attempts [INFERRED — confirm].

### `[DRIFT YYYY-MM-DD] {file}:{section} — description`

The spec and the code disagree. Flagged during work, dated the day it is flagged, and it
**must** be resolved before the spec counts as accurate again. Drift is the most corrosive
failure mode of a corpus: unresolved, it teaches readers to distrust the docs, and a
distrusted corpus is dead weight. The date is what lets the drift report (§11) find markers
that have sat too long.

A drift marker is also a legitimate **decision record**: when the author decides the *code*
is wrong and the rule stays as the target, the marker documents the gap and the migration
debt instead of silently rewriting the rule to match the code. Such a marker lives under the
spec's `## Architecture decisions` section, and the drift report skips markers there — they
are deliberate, not forgotten.

---

## 8. Selectivity — when a unit gets a spec

A unit gets a spec when **at least one** holds:

- **(A) Non-derivable complexity.** Logic you cannot read off the code: state machines,
  business rules with real branching, internal patterns (strategy, factory, adapter), a
  non-standard internal layout, more than two state modules.
- **(B) Subtle behaviour with security or auth implications.** Auth flows, permission
  gating, session handling, anything where being wrong is a vulnerability.
- **(C) A public surface others reuse heavily.** Reusable components, shared base classes,
  utilities exposed beyond the unit.

**Trivial CRUD gets no spec.** A list plus a modal form, one state, no internal patterns —
the code and the conventions are enough. Every spec file is drift surface; a spec that
restates the code is a liability.

Excluded units are **documented, not ignored**. Two acceptable escape hatches:

1. The content is really an area-wide concern → it goes in `architecture.md`.
2. A **code-level pointer** — a comment at the top of the unit's entry file:

```typescript
// Session-expiry behaviour and its interaction with the refresh token are documented in
// frontend/specs/architecture.md → "Auth and session lifetime".
```

Keep the exclusion list in one place, with the reason. A unit that later grows into A/B/C
gets its spec **then**, not preemptively.

---

## 9. One file or a folder

Default: **one file per unit**. Correct for the vast majority; do not reach for a folder.

A unit **graduates to a folder** only when **both** hold:

1. **Multiple broad, independently-evolving subsystems.** Two or more concepts each
   substantial on its own, distinct enough that they change for different reasons, and at
   least one earning its own spec under §8. Three CRUD pages do not qualify; an editor plus
   a scheduling engine plus an admin area do.
2. **The single file has become a growth or merge-contention problem.** Unrelated features
   keep editing it, or one subsystem already dominates it.

```
specs/features/{unit}/
  README.md          ← orchestrator / index
  {subsystem-a}.md
  {subsystem-b}.md
```

The **orchestrator** holds only what is genuinely shared and stable: the intro in business
terms, the sub-feature map, the routes table for the whole unit, cross-cutting concerns
spanning more than one subsystem, and a pointer index with one line per subsystem. It holds
**no** subsystem internals.

**The golden rule: no concept lives in two files.** A concept is documented in exactly one
file — the one owned by the subsystem that owns it. Everywhere else, *point* to it. Never
duplicate. Duplicated content is how a multi-file spec rots: the copies drift, and no
reader can tell which is authoritative.

---

## 10. The spec-first rule

**Spec and code travel together in the same commit.** Non-negotiable.

- New unit that crosses the §8 bar → write its spec first, review it with the author, then
  implement. Below the bar there is no spec to write first.
- Bug fix that reveals a wrong spec → fix the spec in the same commit.
- Refactor that changes a pattern → update `conventions.md` alongside the code.

A spec written ahead of the code may describe **intended** behaviour. It becomes
present-tense truth in the commit that implements it, and it lands in that commit — not
before. A change that alters specced behaviour without a spec update is not done. Never
leave the spec "for later" — later is where corpora go to die.

### Living specs vs change plans

Agents produce two kinds of written plan, and they must not mix:

- **Specs** are durable. They live in `specs/`, describe the system as it is, and are kept
  true.
- **Change plans** — a task list, a step-by-step plan, a proposal an agent writes before a
  change — are temporary. They live in a clearly separate place (`.plans/`, gitignored, or
  outside the repo), never under `specs/`.

When the change lands, its plan is deleted, and anything in it that is still true and
non-obvious is folded into the relevant spec. A plan left behind reads like a spec, is out
of date within a week, and an agent will treat it as the truth.

---

## 11. Automated checks

The convention is only real if a machine checks it. Run the checks in CI if the project has
one, or as a pre-commit hook if it does not — what matters is that the author never has to
remember them. Four checks — and their **severity matters as much as their existence**:

| Check | Severity | Verifies |
|---|---|---|
| **Header lint** | **blocking** | `_Date:` and `_Status:` present, in any order; status from the closed vocabulary; dates well-formed and not in the future; `_Validated:` only on `active` files, and every `active` file has one |
| **Link check** | **blocking** | every relative link resolves to a real path, case included |
| **Spec-first** | warning, optional, local | a commit touching a specced slice also touches its spec (sketch below) |
| **Drift & budget report** | warning | `[DRIFT YYYY-MM-DD]` markers older than 30 days, except those under `## Architecture decisions`; the validation backlog (every `active` file whose `_Date` is later than its `_Validated`); unit specs tripping **both** size thresholds; changelog residue |

**Blocking checks must be mechanical and free of false positives.** "Does this code change
need a spec?" is a judgement call, so it is a warning — block it and you learn to bypass it,
and a check you bypass is worse than a report you read. Give every warning-only check an
**explicit exception list**, so known debt stays visible instead of firing on every commit.

### The two blocking checks, day one

Small enough to write before the first spec. Python 3, standard library only:

```python
#!/usr/bin/env python3
# scripts/check_specs.py — header lint + relative-link check. Exits 1 on any error.
import datetime, re, sys
from pathlib import Path

STATUSES = {"requires author review", "active"}
DECISION_STATUS = re.compile(r"accepted|superseded by \d{4}")
HEADER = re.compile(r"^_(Date|Validated|Status): (.+?)_$", re.M)
LINK = re.compile(r"\[[^\]]*\]\(([^)\s]+)\)")
DAY = re.compile(r"\d{4}-\d{2}-\d{2}")
today = datetime.date.today().isoformat()
errors = []

for spec in Path(".").glob("**/specs/**/*.md"):
    if "node_modules" in spec.parts:
        continue
    text = spec.read_text(encoding="utf-8")
    header = dict(HEADER.findall("\n".join(text.splitlines()[:8])))
    status = header.get("Status", "")
    is_decision = "decisions" in spec.parts
    if "Date" not in header or not status:
        errors.append(f"{spec}: missing _Date or _Status")
    elif not (DECISION_STATUS.fullmatch(status) if is_decision else status in STATUSES):
        errors.append(f"{spec}: unknown status '{status}'")
    if not is_decision and (status == "active") != ("Validated" in header):
        errors.append(f"{spec}: _Validated must be present exactly on active files")
    for field in ("Date", "Validated"):
        value = header.get(field)
        if value and (not DAY.fullmatch(value) or value > today):
            errors.append(f"{spec}: bad _{field} '{value}'")
    prose = re.sub(r"```.*?```", "", text, flags=re.S)
    for target in LINK.findall(prose):
        path = target.split("#")[0]
        if path and not re.match(r"[a-z]+:", path) and not (spec.parent / path).exists():
            errors.append(f"{spec}: broken link '{target}'")

print("\n".join(errors))
sys.exit(1 if errors else 0)
```

On a case-insensitive filesystem (macOS, Windows) `exists()` cannot see a wrong-case link;
run the same script in a Linux CI job, or accept that gap locally.

### The spec-first warning (optional)

The pre-commit hook is versioned in `scripts/hooks/pre-commit` and enabled once per clone
with `git config core.hooksPath scripts/hooks`. It runs the blocking checks above, then one
mapping rule: a staged change under `frontend/src/app/features/{slice}/` while
`frontend/specs/features/{slice}.md` exists and is not staged. That part warns and never
blocks:

```sh
#!/bin/sh
# scripts/hooks/pre-commit — blocking spec checks + spec-first warning
python3 scripts/check_specs.py || exit 1
staged=$(git diff --cached --name-only)
for slice in $(echo "$staged" | sed -n 's#^frontend/src/app/features/\([^/]*\)/.*#\1#p' | sort -u); do
  spec="frontend/specs/features/$slice.md"
  if [ -f "$spec" ] && ! echo "$staged" | grep -qx "$spec"; then
    echo "warning: slice '$slice' changed but $spec did not"
  fi
done
exit 0
```

Slices without a spec are silent by construction — they are below the §8 bar.

---

## 12. Ownership

The author owns every spec. The division that matters is between the author and the
agents: **agents write, the author confirms.** An agent may create and update any spec, and
should whenever its change touches specced behaviour; only the author moves a file to
`active`. When the area changes and the spec drifts, it is the author who decides whether
the spec or the code is wrong — an agent flags the drift (§7), it does not settle it.

### Review checklist

What the author checks before confirming a spec:

- [ ] Title and opening paragraph accurately describe what the unit does.
- [ ] Business rules explicit — no "it works as expected".
- [ ] Data shapes documented with types and constraints.
- [ ] External surface includes auth requirements and response shape.
- [ ] Known issues and tech debt documented, not hidden.
- [ ] Nothing duplicated from another spec — links instead.
- [ ] `_Date:` bumped if the change is substantive; `_Status:` and `_Validated:` untouched
      unless a validation happened.

---

## 13. Bootstrap order

1. `README.md` + `AGENTS.md` — orientation, commands, the spec-first rule — and the
   `CLAUDE.md` bridge next to it (§2).
2. `specs/domain/glossary.md` — **vocabulary first.** Cheapest artifact, highest return:
   every later spec, every identifier and every conversation reuses it.
3. `specs/guide.md` — this document, adapted. Written **before** the corpus grows, because
   retrofitting a convention onto forty files is a project of its own.
4. Per area: `AGENTS.md` + its `CLAUDE.md` bridge, `specs/README.md`, `overview.md`,
   `architecture.md` (including the chosen library versions — Part II, "Versions"),
   `conventions.md`.
5. The header + link checks from §11. Day one — one short script, and it is what keeps the
   rest honest.
6. **The lint rules that make the architecture's invariants real** (Part II §1): the
   slice-boundary rule, and whatever naming convention you wrote down. Before the second
   slice exists — retrofitting a boundary onto code that already crossed it is not a lint
   fix, it is a refactor.
7. Unit specs, **on demand only**, as units cross the §8 bar.
8. `recipes/` the second time a procedure is run.

### Bootstrapping specs from existing code

When the corpus arrives after the code, an agent can draft the specs by reading it. It
cannot know intent, only behaviour, so:

- Everything deduced rather than read from an explicit source carries the
  `[INFERRED — confirm]` marker (§7). A rule the code merely happens to follow is the most
  common wrong inference.
- Every drafted file starts as `requires author review`, with no `_Validated:` line.
- The author confirms file by file: removes or corrects each marker, then moves the file to
  `active`. A file still carrying a marker is never `active`.

Draft in the bootstrap order above, and only for units that cross the §8 bar — a code
reading produces a spec for everything unless told not to.

---

## 14. Anti-patterns

| Anti-pattern | Why it kills the corpus |
|---|---|
| Spec as changelog | Present tense only; git holds history |
| The same concept in two files | Copies drift; no reader knows which is authoritative |
| A spec for every unit | Coverage theatre: maximum drift surface, minimum trust |
| Everything in the always-loaded `AGENTS.md` | Costs context on every task; it should route, not teach |
| Spec in a separate commit "to keep the diff clean" | The spec update never lands |
| Blocking a commit on a judgement call | You learn to bypass it; the check stops meaning anything |
| Rewriting a rule to match drifting code | Silently ratifies the drift — flag it and decide deliberately |
| Deleting content to meet the size budget | The budget signals *split*, never *shrink* |
| A spec explaining the framework | Explain your system; the framework has its own docs |
| Content in `CLAUDE.md` | Two entry points drift; each harness sees a different project |
| A change plan left in the repo after the change | Reads like a spec, is stale within a week |

---

# Part II — Frontend architecture

**Angular · NgXs — standalone, zoneless, zero NgModules.**
The structural ideas (§1–§4) transfer to any framework; the code (§5–§6) does not.

### Versions

This guide pins no versions, so it stays valid as the stack moves. At bootstrap the agent
picks the **latest stable major** of each library, verified against the package registry
(`npm view {package} dist-tags`) or the official docs **at that moment** — never from its
training memory, which is always behind. Majors that must move together stay aligned:
NgXs majors track Angular majors, and so do the NgXs plugins and the Angular-based UI
library. The chosen versions are recorded in `frontend/specs/architecture.md`, the only
place in the corpus a version number appears.

Where this guide describes framework behaviour, confirm it against the docs of the version
you chose before writing it into a spec.

## 1. The pattern

**Vertical Slice Architecture with a Shared Kernel**, guided by **Screaming Architecture**.

**Screaming Architecture** (Robert C. Martin): the structure of the system must communicate
its business purpose, not its technical implementation. Opening the project tells you what
it *does*, not which framework it uses.

Applied at two levels:

- **Structure** — top-level folders name business domains (`orders/`, `products/`,
  `customers/`), never technical layers (`controllers/`, `repositories/`, `services/`).
- **Code** — every identifier names its business concept explicitly. No abbreviations, no
  single-letter names except loop indices, booleans prefixed `is` / `has` / `can`.

**Vertical Slice Architecture**: each feature owns its full stack — components, state,
services, models, guards. Slices do not depend on each other.

```
┌──────────────┬──────────────┬──────────────┬──────────────┐
│   orders/    │  products/   │  customers/  │   reports/   │  ← vertical slices
│  components  │  components  │  components  │  components  │
│  internal/   │  internal/   │  internal/   │  internal/   │
└──────┬───────┴──────┬───────┴──────┬───────┴──────┬───────┘
       │              │              │              │
┌──────▼──────────────▼──────────────▼──────────────▼───────┐
│          shared kernel (src/kernel/, src/shared/)          │  ← cross-cutting
└────────────────────────────────────────────────────────────┘
```

**The rule: a slice never imports from another slice.** Shared code lives only in the
shared kernel. This is the one invariant that makes the whole thing worth doing — the
moment slices import each other you have a distributed ball of mud with extra folders.

### Enforce it in ESLint on day one

Before the second slice exists. A prose invariant is an aspiration; a lint rule is an
invariant. Use `eslint-plugin-boundaries` (MIT): it resolves every import to the file it
points at, so it catches relative paths (`../../customers/...`) and every folder of another
slice — not just its `internal/` — which a path-pattern rule like `no-restricted-imports`
cannot:

```js
// eslint.config.mjs
import boundaries from 'eslint-plugin-boundaries';

export default [
  {
    files: ['src/**/*.ts'],
    plugins: { boundaries },
    settings: {
      'import/resolver': { typescript: true },   // resolves the path aliases
      'boundaries/elements': [
        { type: 'slice', pattern: 'src/app/features/*', capture: ['slice'] },
        { type: 'kernel', pattern: 'src/kernel/*' },
        { type: 'shared', pattern: 'src/shared/*' },
      ],
    },
    rules: {
      'boundaries/element-types': ['error', {
        default: 'allow',
        rules: [
          {
            from: 'slice',
            disallow: [['slice', { slice: '!${from.slice}' }]],
            message: 'A slice never imports another slice. Promote to src/kernel/ or src/shared/.',
          },
          {
            from: ['kernel', 'shared'],
            disallow: ['slice'],
            message: 'The kernel never imports a slice. Depend on an injection token instead.',
          },
        ],
      }],
    },
  },
];
```

The resolver setting needs `eslint-import-resolver-typescript` (ISC). Option names have
moved between plugin majors; check the plugin's docs for the version you install.

When a genuine exception exists — two features that are really one domain — document it in
the slice spec under `Cross-cutting consumption`, with the lint override next to it. An
undocumented exception is a bug; a documented one is a decision.

### When something must be shared

Two slices need the same thing. In order of preference:

1. **It is domain state** → promote it to `src/kernel/{domain}/`.
2. **It is a component, pipe or directive** → promote it to `src/shared/`.
3. **It is a business rule** → promote the rule, not the caller: a pure function in
   `src/kernel/{domain}/`.
4. **It is neither, and the two slices just resemble each other** → duplicate it.
   Two similar-looking rules that change for different reasons are not one rule.

---

## 2. Workspace layout

```
src/
├── app/
│   ├── app.ts / app.html / app.scss  # root component (standalone)
│   ├── app.config.ts               # provideStore, provideRouter, provideHttpClient
│   ├── app.routes.ts               # top-level routes, all lazy
│   └── features/{slice}/           # one vertical slice per business capability
│       ├── {slice}.routes.ts       #   routes + guards + the slice's providers
│       ├── {sub-feature}/          #   one folder per page/screen
│       ├── components/             #   components shared across this slice's pages
│       └── internal/               #   slice-private state, services, models, guards
├── kernel/                         # global domain state: auth, profile, settings…
├── layout/                         # app shell: topbar, sidebar, navigation
├── shared/                         # standalone components, pipes, directives, utils
├── styles/                         # global styles, theme tokens, fonts
├── environments/
└── test/                           # fixture builders (§7)
```

**There is no `shared/shared.module.ts`.** A barrel that re-exports the UI library, forms
and i18n forces every lazy slice to drag the whole barrel into its bundle — the single
biggest enemy of tree-shaking in a module-era Angular app. `shared/` holds standalone
building blocks; each component imports exactly the ones it uses.

### Path aliases

| Alias | Maps to |
|---|---|
| `@app/*` | `src/app/*` |
| `@kernel/*` | `src/kernel/*` |
| `@shared/*` | `src/shared/*` |
| `@layout/*` | `src/layout/*` |
| `@env/*` | `src/environments/*` |
| `@test/*` | `src/test/*` |

**Always use aliases across a boundary; relative paths only inside your own folder.** A
`../../../kernel/...` import is unreviewable and hides the coupling the architecture exists
to control.

### Component prefix

Pick one prefix for the whole app (`app-`, or your product's short name) and enforce it with
`@angular-eslint/component-selector` and `directive-selector`. Elements get
`app-order-list`; attribute directives get `appAutofocus`. Consistency is the whole point;
which prefix you choose does not matter.

---

## 3. The two tiers — `kernel/` and `internal/`

The non-UI half of the app — state, services, models, guards — lives in exactly two tiers.
They are named differently **on purpose**: one is importable from everywhere, the other
from nowhere, and the import site should say which.

> **Why not `dao/` for both?** A Data Access Object is a specific pattern: an object
> abstracting persistence access. These folders hold route guards, validators, adapters and
> business constants — none of which are data access. Worse, a technical-role name borrowed
> from a persistence pattern is exactly what Screaming Architecture argues against, and
> using *the same* name for both tiers hides the most important invariant in the system.
> `kernel/` says *shared on purpose*; `internal/` says *private to this slice* — the only
> thing that matters about tier 2 — and makes the boundary visible at every import site.

### Tier 1 — Shared kernel (`src/kernel/`)

Cross-cutting domains consumed by several slices: `auth`, `profile`, `settings`,
`notification`, `router`.

```
src/kernel/{domain}/
├── {domain}.providers.ts    # provide{Domain}() — registers the store
├── models/
├── services/
├── guards/
└── store/                   # the four-file set, see Tier 2
```

**A domain with no state has no providers file.** `{domain}.providers.ts` exists only to
call `provideStates()`. A domain that is just a stateless service declares
`@Injectable({ providedIn: 'root' })` and ships `models/` + `services/` alone — one
instance by construction, tree-shakeable when unused. Adding an empty providers file to
match the template is ceremony.

State the whole app needs (auth, profile) is registered **once** in `provideStore()`. State
only some areas need is registered by those areas' routes.

**Dependency direction between kernel domains is one-way and explicit.** When domain A
reacts to domain B's actions, A imports B's symbols and B imports nothing from A. Write the
lock into `architecture.md` — it is invisible in the code and the first thing a newcomer
breaks.

### Tier 2 — Slice-internal (`app/features/{slice}/internal/`)

Every slice owns a private `internal/`, **never imported from outside the slice**.

```
app/features/{slice}/internal/
├── {slice}.providers.ts     # provide{Slice}Internal() — the slice's stores
├── models/
├── services/
├── store/           # flat, or one {subdomain}/ folder per subdomain when there are several
│   └── {subdomain}/
│       ├── {subdomain}.state.ts     # state model interface + INITIAL_{SUBDOMAIN}_STATE
│       ├── {subdomain}.store.ts     # @State class {Subdomain}Store — @Action handlers
│       ├── {subdomain}.actions.ts   # action classes
│       └── {subdomain}.query.ts     # {Subdomain}Query — memoized createSelector statics
├── guards/          # the slice's route guards — one home, no exceptions
└── constants/       # optional — values shared by two or more of the slice's components
```

Slice stores are registered in the slice's **route** `providers`, never in `provideStore()`.
Route registration is lazy registration: the store class ships in the slice's lazy chunk and
joins the store when the route is first activated, so it cannot leak into the initial bundle
through a stray import. Once registered it stays in the store — leaving the route does not
remove it.

### Optional `internal/` folders — introduce on first need

Only when the slice actually has them. An empty folder waiting for entries is noise, and
each of these is exactly what the slice spec's `Internal surprises` section documents:

| Folder | Holds |
|---|---|
| `adapters/` | wire ⇄ domain shape translation |
| `validators/` | domain validation rules reused across components |
| `providers/` | injection-token providers the slice supplies to shared components |
| `factory/` | construction of polymorphic domain objects |
| `utils/` | pure functions with no injection |
| `constants/` | business values shared by two or more consumers |

### Services

| Scenario | Structure |
|---|---|
| All services are HTTP | `services/` flat |
| HTTP **and** domain-logic services | `services/api/` + `services/{subdomain}/` |

Use the split only when the slice genuinely has both. Do not add `api/` to mirror the
pattern when there is nothing to split against.

### Constants

Business values shared by two or more of a slice's components live in
`internal/constants/{slice}.constants.ts`.

- Keep them **out of `*.model.ts`**: model files describe data *shapes*, not values.
- A value used by one component stays in that component. Promote it when a second consumer
  appears, or when it is a cross-cutting business contract.

---

## 4. Anatomy of a slice

```
app/features/orders/
├── orders.routes.ts                      # routes + guards + provideOrdersInternal()
│
├── order-list/                           # sub-feature: a page
│   ├── order-list.ts                     #   class OrderList
│   ├── order-list.html
│   ├── order-list.scss
│   └── order-list.spec.ts
├── order-detail/
│   ├── order-detail.ts
│   ├── order-detail.html
│   └── components/                       #   children used ONLY by order-detail
│       ├── order-detail-lines/
│       └── order-detail-timeline/
├── components/                           # shared across this slice's pages
│   └── order-status-badge/
│
└── internal/                             # ← private to this slice
    ├── orders.providers.ts
    ├── models/
    │   └── order.model.ts
    ├── services/
    │   └── orders.service.ts
    ├── guards/
    │   └── order-detail.guard.ts
    └── store/
        ├── orders/
        │   ├── orders.state.ts
        │   ├── orders.store.ts
        │   ├── orders.actions.ts
        │   ├── orders.query.ts
        │   └── orders.store.spec.ts
        └── order-detail/
            ├── order-detail.state.ts
            ├── order-detail.store.ts
            ├── order-detail.actions.ts
            └── order-detail.query.ts
```

Read that tree top to bottom: **it screams `orders`.** Every folder name is a business
concept — list, detail, lines, timeline, status badge. Not one technical layer name appears
above the `internal/` boundary, and inside it the layer names (`services/`, `store/`) are
the *only* place they are allowed, because there the technical role *is* the concept.

Three placement rules, in the order they get violated:

- **A child component lives inside the folder of its only consumer**
  (`order-detail/components/`). It moves up to the slice's `components/` when a second page
  in the slice needs it, and to `src/shared/` only when a second *slice* needs it.
- **Guards live in `internal/guards/`. One home, always.** The moment half your slices put
  guards at the slice root and half under `internal/`, nobody knows where to look.
- **Tests live next to the file they test.** Not in a parallel `__tests__/` tree that drifts
  out of sync the first time someone moves a folder.

---

## 5. Code patterns

### Bootstrap — the only place global wiring lives

```typescript
// app/app.config.ts
import { ApplicationConfig } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { provideStore } from '@ngxs/store';
import { withNgxsRouterPlugin } from '@ngxs/router-plugin';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(appRoutes, withComponentInputBinding()),
    provideHttpClient(withFetch()),
    provideStore([AuthStore, ProfileStore], withNgxsRouterPlugin()),
    { provide: ENV, useValue: environment },
  ],
};

// main.ts
bootstrapApplication(App, appConfig);
```

```typescript
// environments/env.token.ts — a typed token beats a magic string
export const ENV = new InjectionToken<Environment>('ENV');
```

**No auth interceptor.** With Supabase as the backend, the Supabase client attaches the
session to every request itself. An `HttpClient` interceptor appears only for a
non-Supabase authenticated backend.

> **The app is zoneless.** Current Angular creates zoneless apps by default; if the version
> you chose does not, enable zoneless change detection here, once. After that the job is not
> to break it. Never add `provideZoneChangeDetection`, and never rely on a side effect being
> picked up "because Angular noticed": state reaches the view through signals and `OnPush`,
> not through a patched event loop.

### Registering state

```typescript
// kernel/settings/settings.providers.ts
export function provideSettings() {
  return provideStates([SettingsStore]);
}
```

```typescript
// app/features/orders/internal/orders.providers.ts
export function provideOrdersInternal() {
  return provideStates([OrdersStore, OrderDetailStore]);
}
```

### Routes — the slice's composition root

There is no slice module. `{slice}.routes.ts` is where the slice is assembled: its stores,
its guards, its pages.

```typescript
// app/features/orders/orders.routes.ts
export const ordersRoutes: Routes = [
  {
    path: '',
    providers: [provideOrdersInternal()],
    children: [
      {
        path: '',
        loadComponent: () => import('./order-list/order-list')
          .then(m => m.OrderList),
      },
      {
        path: ':id',
        canActivate: [orderDetailGuard],
        loadComponent: () => import('./order-detail/order-detail')
          .then(m => m.OrderDetail),
      },
    ],
  },
];
```

```typescript
// app/app.routes.ts — the slice is reached lazily, by its routes array
export const appRoutes: Routes = [
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      {
        path: 'orders',
        loadChildren: () => import('@app/features/orders/orders.routes')
          .then(m => m.ordersRoutes),
      },
    ],
  },
  {
    path: 'auth',
    loadChildren: () => import('@app/features/auth/auth.routes')
      .then(m => m.authRoutes),
  },
];
```

### Guards are functions

```typescript
// internal/guards/order-detail.guard.ts
export const orderDetailGuard: CanActivateFn = route => {
  const store = inject(Store);
  const router = inject(Router);

  return store.dispatch(new LoadOrder(route.params['id'])).pipe(
    map(() => true),
    catchError(() => of(router.parseUrl('/orders'))),
  );
};
```

No class, no `@Injectable`, no `providers: [...]` entry. Cross-cutting guards live in
`kernel/auth/guards/`; a slice's guards live in its `internal/guards/`.

### The component ⇄ store contract

**Components dispatch actions and select state. They never call services directly.**
Services live in `kernel/` or `internal/` and are invoked only by `@Action` handlers inside
store classes. This keeps components thin and testable: their only dependency is the store.

Every store domain or subdomain is the same four files:

| File | Holds |
|---|---|
| `x.state.ts` | the state model interface + `INITIAL_X_STATE` |
| `x.store.ts` | the `@State` class `XStore` and its `@Action` handlers |
| `x.actions.ts` | the action classes |
| `x.query.ts` | `XQuery` — every selector, as memoized `createSelector` statics |

### State model

```typescript
// internal/store/orders/orders.state.ts
export interface OrdersStateModel {
  isLoading: boolean;
  items: Order[];
  total: number;
  filter: OrdersFilter;
}

export const INITIAL_ORDERS_STATE: OrdersStateModel = {
  isLoading: false,
  items: [],
  total: 0,
  filter: DEFAULT_ORDERS_FILTER,
};
```

- **No `I` prefix.** `OrdersStateModel`, not `IOrdersState` — the `I` is a C#/Java hangover
  that Angular's own style guide drops.
- The state `name` in the decorator is the **plain domain name** in camelCase: `orders`,
  `orderDetail`. No `_state` suffix; it only ever existed to disambiguate devtools entries
  and says nothing the class name doesn't.
- Whatever you pick, **enforce it with a lint rule the same afternoon.** A naming convention
  that lives only in prose ends up with a 1-in-200 compliance rate, and then the spec has
  taught every agent that specs are decorative.

### Actions

```typescript
// internal/store/orders/orders.actions.ts
const KEY_STATE = '[ORDERS]';

export class LoadOrders {
  static readonly type = `${KEY_STATE} Load orders`;
  constructor(public payload: OrdersFilter) {}
}

export class ClearOrders {
  static readonly type = `${KEY_STATE} Clear orders`;
}
```

- `static readonly type` — always `readonly`.
- `KEY_STATE` at the top of the file, format `[NAMESPACE]`.
- With a payload: `constructor(public payload: T)`. Without: no constructor.

### Store

```typescript
// internal/store/orders/orders.store.ts
@State<OrdersStateModel>({
  name: 'orders',
  defaults: INITIAL_ORDERS_STATE,
})
@Injectable()
export class OrdersStore {
  private readonly ordersService = inject(OrdersService);

  @Action(LoadOrders)
  loadOrders(
    { patchState }: StateContext<OrdersStateModel>,
    { payload }: LoadOrders,
  ): Observable<OrdersPage> {
    patchState({ isLoading: true, filter: payload });

    return this.ordersService.list(payload).pipe(
      tap(({ items, total }) => patchState({ items, total, isLoading: false })),
      catchError(error => {
        patchState({ isLoading: false });
        return throwError(() => error);
      }),
    );
  }

  @Action(ClearOrders)
  clearOrders({ setState }: StateContext<OrdersStateModel>): void {
    setState(INITIAL_ORDERS_STATE);
  }
}
```

A handler that fails must leave the state consistent — reset `isLoading` in `catchError`,
or the UI spins forever on the first network error.

### Derive from the narrowest selector

Selectors are memoized on their inputs — but a selector over the store class has the
**whole model** as its input. It recomputes whenever *any* field changes, `isLoading`
included. A selector that only picks a field is harmless — it returns the same reference —
but one that derives — filters, maps, sorts, composes — then returns a new reference for
unchanged data, re-rendering everything downstream. So only the field-picking selectors
take the whole model; a derived selector is built with `createSelector` over the specific
selectors it needs:

```typescript
// Bad — depends on the whole model: re-filters, and emits a new array, on every isLoading flip
static readonly pendingOrders = createSelector([OrdersStore], (state: OrdersStateModel) =>
  state.items.filter(order => order.status === 'pending'),
);
```

```typescript
// Good — internal/store/orders/orders.query.ts
export class OrdersQuery {
  static readonly items = createSelector([OrdersStore], (state: OrdersStateModel) => state.items);

  static readonly isLoading = createSelector(
    [OrdersStore],
    (state: OrdersStateModel) => state.isLoading,
  );

  // Recomputes only when `items` changes
  static readonly pendingOrders = createSelector([OrdersQuery.items], (items: Order[]) =>
    items.filter(order => order.status === 'pending'),
  );

  // The only place a selector may depend on MULTIPLE states
  static readonly selectedOrder = createSelector(
    [OrdersQuery.items, RouterState.params],
    (items: Order[], params: Params) => items.find(order => order.id === params['id']),
  );
}
```

`createSelector` type-checks the projector against its input selectors. When it fails the
build, that is a feature; do not paper over it with `any`.

### Services

```typescript
// internal/services/orders.service.ts
@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(ENV).apiUrl;

  list(filter: OrdersFilter): Observable<OrdersPage> {
    return this.http.get<OrdersPage>(`${this.baseUrl}/orders`, { params: { ...filter } });
  }

  getById(orderId: string): Observable<Order> {
    return this.http.get<Order>(`${this.baseUrl}/orders/${orderId}`);
  }
}
```

`providedIn: 'root'` by default. A service appears in a route's `providers` only when it
genuinely must be a per-route instance.

With Supabase as the backend, the same shape holds with a different transport: the service
calls the client wrapped by `SupabaseService` in `@kernel/supabase` instead of `HttpClient`,
with `async`/`await` rather than RxJS wrappers.

### Components

```typescript
// order-list/order-list.ts
@Component({
  selector: 'app-order-list',
  templateUrl: './order-list.html',
  styleUrl: './order-list.scss',
  imports: [DataTable, OrderStatusBadge, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderList {
  private readonly store = inject(Store);

  readonly customerId = this.store.selectSignal(ProfileQuery.customerId);
  readonly orders = this.store.selectSignal(OrdersQuery.items);
  readonly isLoading = this.store.selectSignal(OrdersQuery.isLoading);
  readonly hasOrders = computed(() => this.orders().length > 0);

  loadPage(page: number): void {
    this.store.dispatch(new LoadOrders({ customerId: this.customerId(), page }));
  }

  openOrder(order: Order): void {
    this.store.dispatch(new Navigate(['/orders', order.id]));
  }
}
```

```html
<!-- order-list/order-list.html -->
@if (isLoading()) {
  <app-spinner />
} @else if (hasOrders()) {
  <app-data-table [rows]="orders()" (rowClick)="openOrder($event)">
    <ng-template #status let-order>
      <app-order-status-badge [status]="order.status" />
    </ng-template>
  </app-data-table>
} @else {
  <p>{{ 'orders.list.emptyMessage' | transloco }}</p>
}
```

- A routed page takes its context from the store or the route, never from inputs nobody
  binds: the customer comes from `@kernel/profile`, navigation is the router plugin's
  `Navigate` action.
- `input()` / `output()` functions, not `@Input()` / `@Output()` decorators.
- `selectSignal` over `select`. It **requires a typed selector or a state token** —
  anonymous functions are not supported.
- Built-in control flow (`@if` / `@for` / `@switch`), never `*ngIf` / `*ngFor`.
- No manual `subscribe` for state, so no `takeUntilDestroyed` boilerplate.

### Reacting to actions

**A component never subscribes to the observable returned by `store.dispatch()`.** It
subscribes to the action stream:

```typescript
// Bad — couples the caller to this one dispatch's completion
this.store.dispatch(new LoadOrders(filter)).subscribe(() => this.scrollToTop());

// Good — the consumer reacts to the action itself
private readonly actions$ = inject(Actions);
private readonly destroyRef = inject(DestroyRef);

ngOnInit(): void {
  this.actions$
    .pipe(ofActionSuccessful(LoadOrders), takeUntilDestroyed(this.destroyRef))
    .subscribe(() => this.scrollToTop());
}
```

This keeps producers decoupled from consumers and makes the data flow explicit. It is also
the main reason to run NgXs at all — see §11.

The rule is about components. Code whose job *is* the completion of one dispatch uses its
observable legitimately: a **guard** or **resolver** that must wait for the load before the
route activates (as `orderDetailGuard` above), and a **test** that awaits an action before
asserting.

### Cross-cutting behaviour without cross-slice imports

When a shared component needs behaviour only one slice can supply, the shared component
depends on an **injection token** and the slice **provides** it in its route. The kernel
stays ignorant of the slice; the slice keeps its logic.

```typescript
// shared/components/entity-picker/entity-search.source.ts
export interface EntitySearchSource {
  search(term: string): Observable<EntityOption[]>;
}
export const ENTITY_SEARCH_SOURCE = new InjectionToken<EntitySearchSource>('ENTITY_SEARCH_SOURCE');
```

```typescript
// app/features/orders/orders.routes.ts
providers: [
  provideOrdersInternal(),
  { provide: ENTITY_SEARCH_SOURCE, useExisting: OrdersSearchSource },
],
```

Reach for this when a behaviour is optional app-wide but required in one slice, and when
the activation gate is a *capability* (does a source exist?) rather than a boolean flag.

### Deferring heavy UI

Route-level lazy loading is for pages. For heavy UI *inside* a page — an editor, a chart, a
map — use `@defer` instead of inventing a sub-route:

```html
@defer (on viewport) {
  <app-order-detail-timeline [orderId]="orderId()" />
} @placeholder {
  <app-skeleton height="12rem" />
}
```

---

## 6. A complete slice, end to end

Every file of a minimal but complete `orders` slice, in dependency order. Nothing here is
elided — this is the whole thing.

```
app/features/orders/
├── orders.routes.ts
├── order-list/
│   ├── order-list.ts
│   ├── order-list.html
│   └── order-list.spec.ts
└── internal/
    ├── orders.providers.ts
    ├── models/
    │   └── order.model.ts
    ├── services/
    │   └── orders.service.ts
    └── store/
        ├── orders.state.ts
        ├── orders.store.ts
        ├── orders.actions.ts
        ├── orders.query.ts
        └── orders.store.spec.ts
```

**1. The domain model** — plain types, no framework:

```typescript
// internal/models/order.model.ts
export type OrderStatus = 'pending' | 'paid' | 'shipped' | 'cancelled';

export interface Order {
  id: string;
  reference: string;
  status: OrderStatus;
  totalAmount: number;
  placedAt: string;
}

export interface OrdersFilter {
  customerId: string;
  page: number;
}

export interface OrdersPage {
  items: Order[];
  total: number;
}
```

**2. The state shape** and its initial value:

```typescript
// internal/store/orders.state.ts
export interface OrdersStateModel {
  isLoading: boolean;
  items: Order[];
  total: number;
}

export const INITIAL_ORDERS_STATE: OrdersStateModel = { isLoading: false, items: [], total: 0 };
```

**3. The service** — the only thing that knows about HTTP:

```typescript
// internal/services/orders.service.ts
@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(ENV).apiUrl;

  list({ customerId, page }: OrdersFilter): Observable<OrdersPage> {
    return this.http.get<OrdersPage>(`${this.baseUrl}/orders`, {
      params: { customer: customerId, page },
    });
  }
}
```

**4. The actions:**

```typescript
// internal/store/orders.actions.ts
const KEY_STATE = '[ORDERS]';

export class LoadOrders {
  static readonly type = `${KEY_STATE} Load orders`;
  constructor(public payload: OrdersFilter) {}
}
```

**5. The store** — the only thing that calls the service:

```typescript
// internal/store/orders.store.ts
@State<OrdersStateModel>({
  name: 'orders',
  defaults: INITIAL_ORDERS_STATE,
})
@Injectable()
export class OrdersStore {
  private readonly ordersService = inject(OrdersService);

  @Action(LoadOrders)
  loadOrders(
    { patchState }: StateContext<OrdersStateModel>,
    { payload }: LoadOrders,
  ): Observable<OrdersPage> {
    patchState({ isLoading: true });

    return this.ordersService.list(payload).pipe(
      tap(({ items, total }) => patchState({ items, total, isLoading: false })),
      catchError(error => {
        patchState({ isLoading: false });
        return throwError(() => error);
      }),
    );
  }
}
```

**6. The query** — every selector the slice exposes:

```typescript
// internal/store/orders.query.ts
export class OrdersQuery {
  static readonly items = createSelector([OrdersStore], (state: OrdersStateModel) => state.items);

  static readonly isLoading = createSelector(
    [OrdersStore],
    (state: OrdersStateModel) => state.isLoading,
  );
}
```

**7. The providers:**

```typescript
// internal/orders.providers.ts
export function provideOrdersInternal() {
  return provideStates([OrdersStore]);
}
```

**8. The routes** — where the slice is assembled:

```typescript
// orders.routes.ts
export const ordersRoutes: Routes = [
  {
    path: '',
    providers: [provideOrdersInternal()],
    loadComponent: () => import('./order-list/order-list')
      .then(m => m.OrderList),
  },
];
```

**9. The component** — dispatches and selects, nothing else:

```typescript
// order-list/order-list.ts
@Component({
  selector: 'app-order-list',
  templateUrl: './order-list.html',
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderList implements OnInit {
  private readonly store = inject(Store);

  readonly customerId = this.store.selectSignal(ProfileQuery.customerId);
  readonly orders = this.store.selectSignal(OrdersQuery.items);
  readonly isLoading = this.store.selectSignal(OrdersQuery.isLoading);

  ngOnInit(): void {
    this.store.dispatch(new LoadOrders({ customerId: this.customerId(), page: 1 }));
  }
}
```

**10. The store test** — behaviour, with the service faked at the boundary:

```typescript
// internal/store/orders.store.spec.ts
describe('OrdersStore', () => {
  let store: Store;
  const ordersService = { list: vi.fn() };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideStore([OrdersStore]),
        { provide: OrdersService, useValue: ordersService },
      ],
    });
    store = TestBed.inject(Store);
  });

  it('stores the loaded page and clears the loading flag', async () => {
    ordersService.list.mockReturnValue(of({ items: [anOrder()], total: 1 }));

    await firstValueFrom(store.dispatch(new LoadOrders({ customerId: 'c1', page: 1 })));

    expect(store.selectSnapshot(OrdersQuery.items)).toHaveLength(1);
    expect(store.selectSnapshot(OrdersQuery.isLoading)).toBe(false);
  });

  it('clears the loading flag when the request fails', async () => {
    ordersService.list.mockReturnValue(throwError(() => new Error('network')));

    await expect(
      firstValueFrom(store.dispatch(new LoadOrders({ customerId: 'c1', page: 1 }))),
    ).rejects.toThrow();
    expect(store.selectSnapshot(OrdersQuery.isLoading)).toBe(false);
  });
});
```

That is a complete vertical: **model → state → service → actions → store → query →
providers → routes → component → test.** Ten files, plus the template. Every new slice starts by copying this shape and deleting
what it does not need.

---

## 7. Testing

### Where tests live

Next to the file they test: `orders.store.ts` → `orders.store.spec.ts`. Never in a parallel
tree — it drifts out of sync the first time someone moves a folder.

Shared fixtures and builders live in `src/test/`, reachable as `@test/*`.

### What is worth testing

Test **behaviour**, not implementation. In descending order of return:

| Layer | Test it when | Value |
|---|---|---|
| **Store** (`@Action` handlers, query selectors) | Always | Highest — this is where the logic is |
| **Pure functions** (`utils/`, `validators/`) | Always | Highest — cheapest test in the codebase |
| **Components with logic** | It dispatches, emits, builds a form, or branches | Medium |
| **Purely presentational components** | Practically never | Low — you are testing the framework |
| **Services** | The service transforms; not when it only forwards to HTTP | Low to medium |

A component whose whole job is to render an input deserves no spec. A component that
decides *what* to dispatch does.

### The builder pattern for fixtures

Never hand-write the same object in twenty tests. One builder per domain type, with
overridable defaults:

```typescript
// src/test/builders/order.builder.ts
export function anOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'order-1',
    reference: 'ORD-0001',
    status: 'pending',
    totalAmount: 100,
    placedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}
```

A test then states only what it cares about: `anOrder({ status: 'cancelled' })`. When the
type gains a field, you change one file, not twenty.

### Stack

Vitest through Angular's official `@angular/build:unit-test` builder. Fake the service at
the store's boundary (as in §6.10), not the `HttpClient` — you are testing your logic, not
Angular's HTTP layer.

Name the test command in `AGENTS.md` and keep it a single command. A test suite that needs
three steps to run is a test suite that stops being run.

---

## 8. Internationalization

Even a single-language app benefits from the discipline, and retrofitting it is expensive.

- **One translation file per slice per language**, scoped: `public/assets/i18n/{scope}/{lang}.json`,
  with app-wide strings in `public/assets/i18n/{lang}.json`. A slice's strings ship with the
  slice and never collide with another slice's edits.
- **Keys mirror the structure**: `{scope}.{page}.{element}`, camelCase segments —
  `orders.list.emptyMessage`, `orders.detail.cancelButton`. A key's location in the file
  tells you where it is used.
- **`en` is the source of truth for keys**; every other language translates it. `es` is the
  default and fallback language.
- **Business vocabulary lives in the values, not in the code.** If the product renames
  "order" to "purchase", that is one translation file per language, not a refactor.
  Identifiers keep the domain term the glossary uses; the *displayed* wording is data.
- **No string concatenation for sentences.** Interpolate parameters
  (`orders.list.count: "{{count}} orders"`); never glue fragments, because word order is
  not universal.

---

## 9. Slice creation checklist

1. Does this deserve a slice, or is it a sub-feature of an existing one? A slice is a
   **business capability**, not a screen.
2. Create `app/features/{slice}/` with `{slice}.routes.ts`. **No module.**
3. Add the lazy entry in `app.routes.ts` via `loadChildren` → the routes array.
4. Create `internal/` with only the folders you need **today**: `models/`, `services/`,
   `store/`, plus `{slice}.providers.ts`.
5. Register the slice's stores in the slice route's `providers`, never in `provideStore()`.
6. Each store domain is the four-file set — `x.state.ts`, `x.store.ts`, `x.actions.ts`,
   `x.query.ts` — flat in `store/`, or one `store/{subdomain}/` folder per subdomain when
   there are several. Derived selectors in `XQuery` are built with `createSelector` over the
   narrowest selectors.
7. Components: sub-feature folders at the top, children nested inside their only consumer.
   Each declares its own `imports`.
8. Guards as `CanActivateFn` in `internal/guards/`.
9. Tests next to the code, fixtures via builders in `@test/*`.
10. Consume the kernel via `@kernel/*` and `@shared/*`. **Import nothing from another
    slice** — the lint rule from §1 will tell you.
11. Does the slice cross the Part I §8 bar? If yes, write `specs/features/{slice}.md` in the
    same commit. If no, write nothing — the conventions cover it.

---

## 10. Non-negotiables

- **No NgModules.** Not for slices, not for state, not for shared UI, not for routing.
- **A slice never imports from another slice.** Lint-enforced; undocumented exceptions are
  bugs.
- **Components never call services** — they dispatch and select.
- **Components never subscribe to `dispatch()`** — they subscribe to the action stream.
  Guards, resolvers and tests are the exceptions.
- **Every derived selector derives from the narrowest selectors** via `createSelector`,
  never from the whole state model.
- **Slice state is registered by the slice's route**, never globally.
- **Every failing `@Action` leaves the state consistent.**
- **Always use aliases** across a boundary.
- **No abbreviations.** Every identifier names its business concept.
- **Never add `provideZoneChangeDetection`.** The app is zoneless; keep it.
- **The spec ships in the same commit** as the behaviour it describes.

---

## 11. Architecture decisions

Recorded here because these are choices, not laws — a future reader deserves the reasoning
instead of having to re-derive it.

### Why NgXs and not a signal store

A real fork, not a formality. The honest scoreboard first.

**Where `@ngrx/signals` is genuinely better:**

- **Signals-native.** State *is* signals; derived state is `withComputed`. No `selectSignal`
  bridge, and the selector-granularity discipline in §5 does not exist. Under zoneless
  Angular this is the grain of the framework.
- **Composition instead of decorators.** `signalStore(withState(), withComputed(),
  withMethods(), withEntities())`, and a custom feature is a reusable function.
  `withEntities` alone replaces entity CRUD you would hand-roll.
- **Store instances can be component-scoped**: provided in a component, a store is created
  and destroyed with it.
- **Far less ceremony for the common case**: a list-plus-filter slice is ~30 lines, with no
  action classes and no `.actions.ts` per subdomain.
- **It has the decoupling primitive too.** `@ngrx/signals/events` provides `eventGroup`,
  `withReducer` + `on`, and an `Events` service whose `events.on(...)` returns a stream. Its
  dispatcher is **scoped** (`self` / `parent` / `global`), which NgXs cannot do: the NgXs
  action stream is one global bus, so every slice's actions are visible to every other
  slice whether you want that or not. For strict VSA, scoped events are the *better* model.

**Why NgXs is chosen anyway:**

1. **The author is fluent in it.** Fluency in the tool you debug under pressure is a real
   engineering criterion, not a compromise. A store whose every slice the author can read at
   a glance beats a leaner one that has to be re-learned on every bug.
2. **It ships one dialect; SignalStore ships a toolkit.** NgXs decides the shape of state
   for you. `signalStore` is composed per store, so agents working without tightly agreed
   conventions produce one dialect per slice — a worse outcome than ceremony, and the
   failure mode agent-written code actually hits.
3. **Devtools are a first-party plugin** (`@ngxs/devtools-plugin`), maintained and released
   with NgXs itself, where SignalStore relies on a community package for the equivalent.

**The cost is accepted explicitly**: more files per subdomain, and the selector-granularity
discipline in §5.

**Revisit criteria — write the outcome here, do not re-argue it from scratch.** Revisit when
ceremony is the dominant complaint, or when the author has real SignalStore fluency
(gained in a deliberate spike, not in production). If you experiment, do it in **exactly
one** slice, documented in that slice's spec with an exit criterion and a date. Two state
patterns by decision is a trial; two by drift is debt with no owner.

Either way the choice is reversible at slice scope, not project scope — which is the actual
job of the `internal/` boundary.

### Why route-level state and not one global store

State registered by the route it belongs to is registered lazily: it ships in that route's
chunk and joins the store the first time the route activates. In the module era a stray
import could pull a feature's state into the initial bundle and nobody would notice.
`provideStates` in a route's `providers` makes that structurally impossible, which is why
`provideStore()` holds only the kernel's app-wide stores.
