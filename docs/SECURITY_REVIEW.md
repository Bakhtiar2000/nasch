# Security review — release threat checklist (M-99)

The checklist in `SECURITY.md` §8, run against the code and the local stack before any
production deployment. Each line says what was checked, where the evidence lives (a test
that keeps it true, or the command that showed it) and the result. Run it again before
every release; a line with no test is the one most likely to have changed.

Scope: both apps as built on the day. Not in scope because not built: payment gateways
(R-13), couriers (R-04), WhatsApp, an SMS provider (Q-02). Not checked here: the
production host (TLS, HSTS at the proxy, firewall, database roles, backups), which
does not exist yet (Q-06, R-12).

## Second run — 2026-12-29

A whole-codebase pass: everything added since the first run (questions, IndexNow, web
vitals, feeds, order risk, blocklist, bot check, staff orders), plus a fresh read of auth,
guards, orders, exports, uploads, settings and the storefront's route handlers and HTML
sinks. Decisions: D-98. Migration: `20261229160000_session_revocation` (two nullable
columns on `users`).

### Fixed

| # | Finding | Severity | Fix and evidence |
|---|---|---|---|
| 1 | **"Require two-factor for the team" was never enforced**, and the console had no screen to turn two-factor on (the API endpoints existed; nothing called them). An owner switching it on got false assurance | High | `AuthGuard` marks a console account without it; `PermissionGuard` refuses every console route (403 `TWO_FACTOR_REQUIRED`), the owner included; account routes stay open. Can't be switched on by someone without it (409) or switched off while required (403). New console page **Two-factor sign-in** and Team → **Reset** (no escalation rules). `hardening.e2e-spec.ts`, `auth.guard.spec.ts`, `two-factor.schema.test.ts` |
| 2 | **Account enumeration by timing at sign-in**: the dummy bcrypt hash for a missing account had cost 10, real hashes ≥ 12, so unknown accounts answered ~4× faster | Medium | Dummy hash made at the configured cost, at boot (`password.service.spec.ts`) |
| 3 | **Account enumeration via sign-in code / password reset**: a second request within 30 s answered **429 for a real account, 200 for an unknown one**; the SMS/mail send was awaited, so real accounts were also slower | Medium | `OtpService.issue(…, { quiet: true })` on the two public flows: the limit is swallowed, the send does not hold the response (`auth.e2e-spec.ts`: same body for a known number within the cooldown and an unknown one, no second SMS) |
| 4 | **Idempotency-Key replay returned another person's order** (name, phone, address, items) to anyone sending the key; the replay also runs before the guest bot check | Medium | The replay goes only to the same signed-in user, or a guest/staff entry with the same phone; anyone else gets 409 with no data (`checkout.e2e-spec.ts` "replays a key only to whoever placed the order") |
| 5 | **Access tokens outlived a revocation**: after "sign out everywhere", a password reset or a detected refresh-token theft, an attacker's access token kept working up to 15 min | Medium | `users.sessionsRevokedAt`; `AuthGuard` refuses tokens from an earlier second. The browser that changed its password refreshes once (`hardening.e2e-spec.ts`) |
| 6 | **Two-factor codes were replayable** within their 90-second window (shoulder-surfed or captured) | Medium | `users.totpLastStep`, claimed by compare-and-set; a code is good once (`totp.spec.ts`, `team.e2e-spec.ts`) |
| 7 | **The order CSV (up to 20,000 rows of names, phones, addresses) needed only `orders.view`**; no export (orders, customers, newsletter) was audited although `SECURITY.md` §6 said so: they are GETs, which the audit interceptor skips | Medium | Order export needs `customers.export` too (button hidden without it); each export writes an entry with actor, IP and route (`hardening.e2e-spec.ts`). Owner decision: only Super Admin holds `customers.export` by default |
| 8 | **Error bodies echoed the full URL**, so `/orders/track?phone=…&t=…` put the phone and the tracking token into any 4xx/5xx body (browser error reporting, proxies) | Low | `path` redacted like the logs (`security.e2e-spec.ts`) |
| 9 | **`change-password` had only the global limit** (300/min) to guess the current password with a stolen access token; `2fa/begin` likewise | Low | `AUTH_THROTTLE` on both |
| — | Defence in depth | — | `AuthGuard` pins HS256 and refuses a token with `jti` (a refresh token is never an access token, even if the two secrets were ever equal) |

### Checked, no change needed

Route guards (`route-permissions.spec.ts` still covers every controller, including the new
ones); questions (signed in, plain text, throttled, capped); analytics and vitals ingestion
(bounded batches, throttled, allow-listed routes); cart token (256-bit, stored hashed);
customer/team mass assignment (whitelisted DTOs; no escalation in `team-rules.ts`);
credentials owner-only; raw SQL (only constant `Prisma.raw` fragments); CSV formula
injection (`csvCell`); uploads (memory, allow-list, magic bytes, random keys); every
`dangerouslySetInnerHTML` is JSON-LD through `jsonLdScript` or the escaped editor
surface, with the server re-validating rich text; the shopping feed escapes XML and maps
fields explicitly (no cost price); `/api/revalidate` and `/metrics` are constant-time
token checks answering 404; IndexNow posts only to a fixed endpoint; no token in
browser storage; env validation (secret lengths, distinct secrets, bcrypt cost).
`npm audit --omit=dev`: frontend 0; backend 4 high, all inside the Prisma CLI (`effect`,
`mysql2`), not reachable from the running API, as on the first run.

### Follow-ups, the same day

The open items of this run, fixed on request. Migration `20261229200000_security_followups`
(one new table, one index; additive).

| Was open | Fix and evidence |
|---|---|
| Checkout's texted code (D-96) could text any number a guest typed: SMS pumping bounded only per number and by the order throttle. The checkout passed no IP to the code at all | `auth.textedCodesPerIpPerDay` (default 50): codes texted from one connection in 24 h, every purpose, checkout included. Over it, checkout and verify-phone answer 429; sign-in codes, reset and sign-up stay silent (no enumeration). `nasch_otp_codes_total{channel,purpose,result}`, alerts `NaschTextedCodesSurge` / `NaschTextedCodesCapped`, RUNBOOK §8 (including the provider-side spend cap, which only the owner can set). `security-followups.e2e-spec.ts` |
| Failed sign-ins locked an identifier for 15 min after 8 attempts from anywhere, so anyone could lock a known staff email out | 8 failures per identifier **per connection**, or 40 from all together (`loginLocked`, `auth-rules.spec.ts`; e2e: 10 failures elsewhere leave the owner's connection working, 8 here lock here, 40 spread lock all) |
| No two-factor recovery codes | Ten codes at enrolment, shown once (copy / download), SHA-256 at rest, spent by compare-and-set; usable at sign-in and to turn two-factor off; a new set with password + code; count left on the page; cleared by disable and by the team reset. Turning two-factor off is now allowed while the team must use it, because the guard keeps the console closed until a new authenticator is set up, and that is what a lost phone needs. `auth-rules.spec.ts`, `security-followups.e2e-spec.ts`, `hardening.e2e-spec.ts`, `two-factor.schema.test.ts` |
| `POST /auth/register` answered 409 for a registered phone or email | `auth.verifyPhoneAtSignUp`: the first submit answers 428 with the same words for a new and a taken number, and texts only the new one (in the background, so the answer takes the same time); the resubmit with the code makes the account, phone verified. An email is reported taken only after the number is proven. **Off by default**: it needs a working SMS provider (Q-02), and until then the 409 remains |

### Open, not fixed here

| Risk | Why it stays | Next step |
|---|---|---|
| Secret scanning + push protection | A GitHub repository setting, not a file; the GitHub CLI is not installed here, so it could not be switched on from this machine | Owner: GitHub → the repository → Settings → Code security → Secret Protection → enable secret scanning and push protection (free on public repositories; private ones need GitHub Secret Protection) |
| The per-connection cap does not stop someone with many addresses | Mobile carriers here share addresses, so a tight per-IP limit would hit real customers (D-92) | A spend cap at the SMS provider when one is chosen (RUNBOOK §8) |
| Sign-up still says 409 for a taken phone/email until `auth.verifyPhoneAtSignUp` is on | No SMS provider yet | Turn it on with the provider (Q-02) |

## First run — 2026-12-23

### Results

| # | Threat | Result | Evidence |
|---|---|---|---|
| 1 | Broken access control (staff beyond permission) | Pass | `route-permissions.spec.ts` loads every controller: no role-named guard, every permission guard after `AuthGuard`, no unguarded route that is not on the public list. It caught the new public `GET /content/menus` the day it was added. Browser: `e2e/access.spec.ts` (401 anonymous, 403 customer on five console APIs) |
| 2 | IDOR on addresses, orders, returns | Pass | `profile.e2e-spec.ts` (another customer's address: 404 on edit and delete), `returns.e2e-spec.ts` (another customer's returns: 404), browser `access.spec.ts` (another customer's order: 404, and the response does not contain the owner's phone) |
| 3 | Price, stock and coupon tampering | Pass | Cart lines take only `variantId` + `quantity`; `checkout.e2e-spec.ts` sends `total`/`subtotal` and gets 400 (`forbidNonWhitelisted`); prices come from `PricingService`, stock is claimed by conditional update in the order transaction (D-22), as are coupon uses |
| 4 | Payment callback forgery and replay | Not applicable yet | No gateway is built (R-13). The design (`SECURITY.md` §4) must be checked when M-24 lands |
| 5 | OTP abuse, SMS pumping | Pass for what is built | `auth.e2e-spec.ts`: per-phone/IP throttles answer 429, the first five attempts pass. No SMS provider yet, so there is nothing to pump; Turnstile is **not built** (R-24) |
| 6 | Account enumeration | Pass | `auth.e2e-spec.ts` "answers a wrong password and an unknown account identically" |
| 7 | Upload abuse | Pass | `file-signature.spec.ts` (magic bytes, not the declared type), memory-only uploads, per-field allow-lists and sizes |
| 8 | Stored XSS in content and reviews | Pass | Content is structured plain-text blocks, never HTML (D-51); links in blocks, banners and menus are site paths or https only (API rules + database checks on menus); reviews render as text. The only `dangerouslySetInnerHTML` are JSON-LD scripts, all through `jsonLdScript` (escapes `<`; `seo.test.ts` with a `</script>` payload) |
| 9 | SSRF | Pass | The API's only outbound HTTP call is the storefront cache refresh, to `REVALIDATE_URL` from validated configuration. No URL from a request is ever fetched (images must already be in our bucket) |
| 10 | Log leakage | **Fixed** | Query-string redaction missed personal data: `/orders/track?…&phone=` logged the customer's phone, the signed tracking link's `t` was logged whole, and staff searches (`searchTerm`, `q`, often a phone) and `email` were kept. `redactUrl` now hides `phone`, `email`, `t`, `q` and any `search*` key (`redact.spec.ts`, 3 new tests). Bodies, headers and cookies were already never logged; the dev SMS log runs only in development and test |
| 11 | Cache poisoning of user data | **Fixed** | API answers carried no `Cache-Control`, so a shared cache keyed by URL could have stored an answer that depends on a cookie or header it cannot see (`/auth/refresh` returns an access token; `/cart` is keyed by the basket token header). Every API answer now says `no-store` unless a handler sets its own (`security.e2e-spec.ts`). Checked live that the storefront's own cache is unaffected: with revalidation off, a name changed in the database showed at once from the API and stayed cached on the product page. No `"use cache"` function reads cookies, headers or user data |
| 12 | Open redirect | **Fixed** | `safeNext` (the sign-in return address) refused `//evil`, `/\evil` and absolute URLs, but not a tab or line break: the browser's URL parser drops those, so `/login?next=/%09/evil.example` signed the user in and sent them to `evil.example`. Reproduced in the browser before the fix (`net::ERR_NAME_NOT_RESOLVED` on the attacker host) and passing after: the value is parsed as the browser will and kept only if it stays on our origin (`safe-next.test.ts`, browser `e2e/security.spec.ts`). English paths were safe by accident (the `/en` prefix); Bengali, the default, was not. Payment return URLs: none exist yet; when they do they are server-built |

### Also found while checking the claims in SECURITY.md

| Claim | Finding | Action |
|---|---|---|
| bcrypt cost ≥ 12 | Production accepted any `BCRYPT_SALT_ROUNDS` from 4 | **Fixed**: boot refuses < 12 outside development/test (`env.validation.spec.ts`) |
| Token secrets | No minimum length outside development/test; a short HMAC key can be guessed offline from one captured token | **Fixed**: `ACCESS_SECRET`/`REFRESH_SECRET` must be ≥ 32 characters (`SETTINGS_ENCRYPTION_KEY` already was, in `secret-box`) |
| "Never reuse `ACCESS_SECRET` for anything else" | It was the root of the tracking-link, unsubscribe-link and analytics-visitor keys (each derived with an HMAC purpose label, so cryptographically separate) | **Fixed** the same day (D-62): links use `LINK_SECRET` and analytics `ANALYTICS_SECRET`, both required and distinct once deployed; rotating `ACCESS_SECRET` now only signs people out |
| Rich text sanitised with `sanitize-html` | Not used since D-51 (no HTML anywhere); the dependency was still installed | Removed the package; `SECURITY.md` corrected |
| Turnstile on register, OTP resend, forms | Not built | R-24 |
| Duplicate-order detection → hold flag | Not built (staff could only hold an order by hand, D-57) | **Built** the same day (D-61): a repeat within 30 minutes is held as `SYSTEM`; `checkout.e2e-spec.ts` |
| Dependabot weekly | No config | **Added** `.github/dependabot.yml` (both apps + Actions, grouped) |
| Secret scanning in CI | Not configured | Enable GitHub secret scanning + push protection on the repository (a setting, not a file) |
| Docker images pinned, non-root | No Dockerfiles yet (Q-06) | With the deployment work |
| Database least privilege, backups, restore drill | Production does not exist yet | With the deployment work; the restore drill is an M-99 item still open |

### Headers as served

API (`security.e2e-spec.ts`): `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`,
`X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`, no `X-Powered-By`; CORS answers
only `FRONTEND_URL`; unknown body fields 400; bodies over 100 kB 413.

Storefront (`e2e/security.spec.ts`): the static CSP (`frame-ancestors 'none'`, `object-src 'none'`,
…), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
`Permissions-Policy` (camera, microphone, geolocation off), no `X-Powered-By`. HSTS is the
proxy's job (`DEPLOYMENT.md`).

Dependencies: `npm audit --omit=dev --audit-level=critical` passes in both apps; the backend's
remaining high findings are inside the Prisma CLI, not reachable from the running API.
