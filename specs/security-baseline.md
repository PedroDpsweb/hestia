# Security Baseline — Web Application Projects

_Date: 2026-11-28_
_Status: requires author review_

A project-agnostic baseline of security rules for new web projects (SPA frontend + API backend + reverse proxy). Every rule here comes from a real audit finding and its remediation. Rules use **MUST** (blocking, enforced in CI where possible), **SHOULD** (default, deviations are recorded with a reason) and **MUST NOT**.

**Hestia adoption.** Frontend: Angular SPA on Vercel. Backend: Supabase (no custom server, no reverse proxy of our own). There is no CI yet: the gates in §6 that can run locally run from the pre-commit hook or by hand. Sections that do not apply are removed below with a one-line reason.

How to adopt it: copy this file into the new repository's specs tree, delete sections that do not apply to the stack, and turn every **MUST** that can be automated into a CI gate on day one. A rule that only lives in a document drifts. A rule that lives in CI does not.

---

## 1. Package manager and supply chain

The package manager is the biggest attack surface a frontend has. A compromised transitive package runs code on developer laptops and CI runners at install time, before a single line of our code executes.

### 1.1 Toolchain

| Rule | Level | Setting |
|---|---|---|
| Use **pnpm** as the only package manager | MUST | — |
| Pin the pnpm version through Corepack | MUST | `"packageManager": "pnpm@<exact>"` in `package.json`; `corepack enable` in CI and images |
| Disable the Corepack download prompt in CI | MUST | `COREPACK_ENABLE_DOWNLOAD_PROMPT=0` |
| Pin the Node version, and make CI images match it | MUST | `.nvmrc` with an exact version; CI images use the same exact tag, never a floating one like `node:22-slim` |
| Do not install package-manager CLIs as dependencies | MUST NOT | no `npm`, `npm-check-updates`, `yarn` in `devDependencies` |

**Why pnpm**: a content-addressed store, a strict `node_modules` layout (no phantom dependencies), and native controls for lifecycle scripts and release age that npm lacks.

### 1.2 Lockfile

| Rule | Level |
|---|---|
| Commit exactly one lockfile (`pnpm-lock.yaml`); delete `package-lock.json` / `yarn.lock` | MUST |
| Every non-interactive install uses `pnpm install --frozen-lockfile` (CI, Dockerfiles, compose) | MUST |
| Key the CI dependency cache on `pnpm-lock.yaml`, store in a project-local `.pnpm-store` | SHOULD |
| Lockfile changes are reviewed like code — an unexpected new transitive package is a review comment | SHOULD |

### 1.3 Versions

| Rule | Level | Setting |
|---|---|---|
| Pin every dependency and devDependency to an **exact** version — no `^`, no `~` | MUST | `save-exact=true` in `.npmrc` |
| Upgrades are deliberate, reviewed bumps | MUST | `pnpm add <pkg>@<version> --save-exact` |
| Force patched versions of vulnerable **transitive** dependencies through overrides, also exact | MUST | `"pnpm": { "overrides": { "<pkg>": "<exact>" } }` |
| Add a CI check that fails on any range in `package.json` | SHOULD | ranges creep back in through `pnpm add` without `--save-exact` |

**Why**: a range lets a compromised patch or minor release install silently on the next `pnpm install`. An exact pin plus a frozen lockfile means nothing changes unless a human changes it.

### 1.4 Release cooldown

| Rule | Level | Setting |
|---|---|---|
| Refuse package versions younger than 3 days | MUST | `minimum-release-age=4320` (minutes) in `.npmrc` |
| Do not add exclusions to the cooldown except for an emergency security patch, recorded with a reason and removed afterwards | MUST NOT | — |

**Why**: most malicious publishes (hijacked maintainer accounts, typosquats) are detected and pulled within hours to a couple of days. A cooldown lets the ecosystem catch them before they reach us.

### 1.5 Install-time scripts

| Rule | Level | Setting |
|---|---|---|
| Lifecycle scripts (`preinstall`, `install`, `postinstall`) run only for an explicit allowlist | MUST | `onlyBuiltDependencies: [...]` in `pnpm-workspace.yaml` (or `package.json` → `pnpm`) |
| Fail the install when a non-allowlisted package wants to build | MUST | `strictDepBuilds: true` |
| Every allowlist entry has a recorded reason (native binary, platform download) | SHOULD | — |

**Why**: install scripts are how most npm supply-chain malware executes. pnpm 10 blocks them by default — the allowlist makes the exceptions visible and reviewed.

### 1.6 `node_modules` layout

| Rule | Level | Setting |
|---|---|---|
| Keep pnpm's strict layout | MUST | do **not** set `shamefully-hoist=true` |
| Every imported package is declared in `package.json` | MUST | phantom dependencies break the pin and audit model |
| Keep the modules-purge confirmation | SHOULD | do not set `confirm-modules-purge=false` |

If a tool genuinely requires hoisting, use a targeted `public-hoist-pattern` for that package only.

### 1.7 Dependency hygiene

| Rule | Level |
|---|---|
| Test-only libraries (fakers, mocks, test environments) live in `devDependencies` and are never imported by production code | MUST |
| Prefer the platform over a dependency (e.g. `crypto.randomUUID()` over `uuid` / faker for IDs) | SHOULD |
| Remove unused tooling instead of patching it (dead dependencies still carry CVEs) | MUST |
| Do not load runtime scripts from third-party CDNs; bundle them | MUST |
| Every new dependency is checked against the organization's allowed-license list before it is added | MUST |

### 1.8 Private registries

Removed: Hestia installs only from the public npm registry.

---

## 2. Secrets

| Rule | Level |
|---|---|
| No credential, token, private key or cloud key in the repository — including "local" or "test" env files | MUST |
| Commit only a template (`.env.example` / `.env.skel`) with placeholder values | MUST |
| Run a secret scanner (e.g. gitleaks) as a blocking CI job and as a pre-commit hook | MUST |
| A secret that ever reached git history is **rotated**, not just deleted — deleting does not unpublish it | MUST |
| Self-signed dev keys are generated at setup time, not committed | SHOULD |
| Never log secrets, tokens, or details that reveal whether a security control is configured | MUST |

---

## 3. Output encoding and XSS (frontend)

The rule of thumb: **data is text until proven otherwise**. Every value that comes from the server or the user is rendered as text. Rendering HTML is the exception, and it always goes through one audited path.

### 3.1 Rendering

| Rule | Level |
|---|---|
| Plain-text fields render through the framework's interpolation (auto-escaped), never through an HTML sink | MUST |
| Fields that legitimately contain HTML render only through **one** central sanitization service + pipe/helper | MUST |
| The sanitizer is a maintained library (DOMPurify) with explicit allowlist profiles — a minimal `basic` profile for formatting and links, a wider `rich` profile only where required (e.g. email bodies) | MUST |
| The sanitizer strips scripts, event handlers and dangerous URL schemes, and forces `rel="noopener noreferrer"` on every `<a>` it outputs | MUST |
| Text that is not HTML (logs, tracebacks, code) never goes through an HTML sink — it gets mangled and it is a sink for no reason | MUST |
| Shared UI components that can render HTML escape by default; the HTML mode is opt-in and sanitized | MUST |

### 3.2 Trust bypasses

| Rule | Level |
|---|---|
| Framework trust bypasses (`bypassSecurityTrust*`, `dangerouslySetInnerHTML`, `v-html`, …) are never applied to external input | MUST NOT |
| A bypass is allowed only after the central sanitizer, or on a value the application fully creates itself (e.g. a locally created `blob:` URL) | MUST |
| No generic "trust this" pipe/helper exists in the codebase | MUST NOT |
| Resource URLs are parsed with `new URL()` and checked against a scheme allowlist (`https:`, `http:`, `blob:`); anything else is rejected | MUST |
| Every remaining raw HTML sink is listed in the spec with the reason it is safe | SHOULD |

### 3.3 Embedded untrusted documents

| Rule | Level |
|---|---|
| Untrusted HTML documents (emails, previews) render in an `<iframe>` with `sandbox` **and** sanitized `srcdoc` — two independent layers | MUST |
| `allow-scripts` is never added to a sandbox that renders untrusted content | MUST NOT |

### 3.4 Links

| Rule | Level |
|---|---|
| Every `target="_blank"` link and `window.open` call sets `noopener noreferrer` | MUST |
| Backend-supplied URLs are displayed as their own label, so the user sees the real destination | SHOULD |

**Why `noreferrer` matters more than `noopener`**: modern browsers already imply `noopener` on anchors, but without `noreferrer` every click leaks the full internal URL (tenant IDs, record IDs) to the third-party site in the `Referer` header. Framework URL sanitizers typically block only `javascript:` — they stop XSS, not phishing.

### 3.5 Tests

| Rule | Level |
|---|---|
| Every sanitization point has a regression test with a hostile payload (`<img src=x onerror=…>`, `<script>`, `javascript:` href) asserting no live node is created | MUST |
| Security invariants are tested even where the project otherwise skips trivial component tests | MUST |

---

## 4. HTTP security headers

Set them at the single egress point (reverse proxy) that serves the SPA, not in the backend framework that never serves it. In Hestia that egress point is Vercel: the headers live in `frontend/vercel.json`.

| Header | Level | Value / rule |
|---|---|---|
| `Content-Security-Policy` | MUST | start from `default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'` and widen per directive only with a recorded reason |
| `script-src` | MUST | no external hosts; no `'unsafe-inline'` / `'unsafe-eval'` for the application. If a third-party admin UI needs them, scope that CSP to its own location |
| `blob:` | SHOULD | add only to the directives that need it. Note: browser PDF viewers load `<object>`/`<embed>` blobs in a child frame, so they check `frame-src`, not only `object-src` |
| `X-Frame-Options` | MUST | `DENY` (or `SAMEORIGIN` on the locations that are framed same-origin) |
| `X-Content-Type-Options` | MUST | `nosniff` on every response, especially downloads |
| `Referrer-Policy` | SHOULD | `strict-origin-when-cross-origin` or stricter |
| `Strict-Transport-Security` | MUST | on every HTTPS environment |
| Headers are defined once and templated into every environment (local, k8s overlays) | MUST | hand-editing dozens of overlays guarantees drift |

**Downloads**: detect the content type from the file bytes (e.g. libmagic), never trust a stored or client-supplied type.

**Debugging tip**: a request shown in the Network tab with "provisional headers" and zero response headers is usually a CSP block, not a backend failure — confirm in the Console.

---

## 5. Authentication and sessions

In Hestia, Supabase Auth issues, rotates and revokes the tokens, and `supabase-js` stores the session in `localStorage`. The cookie rows are an accepted deviation while there is no server of our own; `@supabase/supabase-js` is the one component that reads and writes the tokens.

| Rule | Level |
|---|---|
| Short-lived access tokens; refresh tokens rotated on use and blacklisted after rotation | MUST |
| Lifetimes are configurable per environment, never hard-coded | MUST |
| Logout invalidates the refresh token server-side, not only client-side | MUST |
| Token refresh is single-flight; requests queued during a refresh (including logout) are not dropped | MUST |
| Tokens live in `httpOnly`, `Secure`, `SameSite=Lax|Strict` cookies set by the backend, not in `localStorage` | SHOULD — design for it from day one; retrofitting it is the hardest item on this list |
| If tokens must live in web storage, exactly one service reads and writes them, and its names say where they live (no "cookie" functions that write `localStorage`) | MUST |
| Cookie-based auth ships with CSRF protection (token header + `SameSite`) | MUST |
| Idle-session timeout: the policy value comes from the backend; the frontend enforces it with a visible warning before logout | SHOULD |
| Security policy values come from the backend as the single source of truth — no frontend fallback defaults; an absent value leaves the feature inert | MUST |

---

## 6. CI security gates

The audits that found the issues above were manual. Each of these turns a manual finding into an automatic one.

| Gate | Level | Blocking |
|---|---|---|
| `pnpm install --frozen-lockfile` | MUST | yes |
| Dependency vulnerability audit (`pnpm audit --audit-level=high` or the platform's dependency scanning) | MUST | yes for high/critical |
| Secret detection (gitleaks or equivalent) | MUST | yes |
| SAST (semgrep or the platform's SAST) | SHOULD | yes for new high findings |
| Container image scanning | SHOULD | yes for critical |
| Exact-pin check on `package.json` | SHOULD | yes |
| Lint rule or check: `target="_blank"` without `rel` | SHOULD | yes |
| Lint rule or check: raw HTML sinks / trust bypasses outside the sanitizer | SHOULD | yes |
| Automated dependency update PRs (Renovate) that respect the cooldown and exact pins | SHOULD | — |
| Lint and format checks run without `--fix` in CI | MUST | yes |

| Rule | Level |
|---|---|
| CI never disables TLS verification (`curl --insecure`, `-k`) — especially while sending a bearer token | MUST NOT |
| Every source file type is either formatted or explicitly ignored — nothing in between | SHOULD |

---

## 7. Process

| Rule | Level |
|---|---|
| Run a recurring security audit with a delta-tracking format: scores per area, what changed since the last one, a P0/P1/P2 roadmap | SHOULD |
| Measure before asserting: every finding is verified against the code (open the template, count the call sites) before it is reported or fixed | MUST |
| Report findings at their honest magnitude, including when measurement shows they are smaller than first claimed | MUST |
| A finding that needs another team (backend, infra, product) is recorded as accepted-and-carried, with its owner — not left unaddressed | MUST |
| Security fixes ship with their spec update and a regression test in the same commit | MUST |
| A security instinct that encodes a product rule (e.g. which link domains are allowed) is a product decision, not a technical default | MUST |

---

## Appendix — package manager settings

Removed: the pinned pnpm reads only auth, registry, TLS and proxy settings from `.npmrc`, and has replaced `onlyBuiltDependencies` with `allowBuilds`. The settings this baseline requires (`saveExact`, `minimumReleaseAge: 4320`, `engineStrict`, `strictDepBuilds`, `allowBuilds`) live in `frontend/pnpm-workspace.yaml`.
