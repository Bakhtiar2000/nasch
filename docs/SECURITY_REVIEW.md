# Security review — release threat checklist (M-99)

The checklist in `SECURITY.md` §8, run against the code and the local stack on
**2026-12-23**, before any production deployment. Each line says what was checked,
where the evidence lives (a test that keeps it true, or the command that showed
it) and the result. Run it again before every release; a line with no test is
the one most likely to have changed.

Scope: both apps as built today. Not in scope because not built: payment gateways
(R-13), couriers (R-04), WhatsApp, an SMS provider (Q-02). Not checked here: the
production host (TLS, HSTS at the proxy, firewall, database roles, backups), which
does not exist yet (Q-06, R-12).

## Results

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

## Also found while checking the claims in SECURITY.md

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

## Headers as served

API (`security.e2e-spec.ts`): `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`,
`X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`, no `X-Powered-By`; CORS answers
only `FRONTEND_URL`; unknown body fields 400; bodies over 100 kB 413.

Storefront (`e2e/security.spec.ts`): the static CSP (`frame-ancestors 'none'`, `object-src 'none'`,
…), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
`Permissions-Policy` (camera, microphone, geolocation off), no `X-Powered-By`. HSTS is the
proxy's job (`DEPLOYMENT.md`).

Dependencies: `npm audit --omit=dev --audit-level=critical` passes in both apps; the backend's
remaining high findings are inside the Prisma CLI, not reachable from the running API.
