# Security

Security rules are enforced by tests where possible (a rule only a document holds will be broken).

## 1. Identity and sessions

| Control | Design |
|---|---|
| Passwords | bcrypt (cost ≥ 12) via one `password.ts`; min length 8 + breached/common-list check; never logged, never returned. |
| Access token | JWT, 15 min, in memory only (never localStorage, never persisted by redux-persist). Carries id only; `AuthGuard` loads role + permissions + status from the DB row each request (so a deactivation or role change applies immediately). HS256 only; a token carrying `jti` (a refresh token) is refused. "Sign out everywhere", a password reset or change, a detected refresh-token theft and a two-factor reset stamp `users.sessionsRevokedAt`: access tokens issued before it are refused at once, not at expiry (D-98). |
| Refresh | Opaque-id JWT naming a `RefreshSession` (`jti`, hashed, UA, IP, lastUsed). HttpOnly, `Secure` (fail-closed when `NODE_ENV` unset), `SameSite=Lax`, path-scoped cookie. Rotation on every refresh; retired token reused within 30 s = racing tab, after that = theft → revoke all sessions. Logout, password change/reset, block revoke rows. |
| OTP | 6 digits, 5-min TTL, hashed at rest, max 5 attempts per challenge, per-phone and per-IP throttle (`OtpChallenge`), a per-connection daily cap on texted codes (`auth.textedCodesPerIpPerDay`, every purpose including checkout; silent where a refusal would reveal an account), alerts on volume (`nasch_otp_codes_total`; RUNBOOK §8), Turnstile on every code request while it is on (D-93), no enumeration (same response whether or not the account exists). |
| Reset / verify codes | Password reset and verification use a 6-digit OTP (`OtpChallenge`): sha256 bound to the challenge id, 5 min lifetime, 5 attempts, 3 per 10 min, 30 s cooldown. Reset revokes every session. `ACCESS_SECRET` signs sessions and nothing else: tracking and unsubscribe links use `LINK_SECRET` (with `LINK_SECRET_PREVIOUS` for a rotation) and analytics visitor keys use `ANALYTICS_SECRET`, each required and distinct outside development/test (D-62). Outside development/test, boot refuses token secrets under 32 characters and bcrypt cost under 12. |
| Enumeration | Public auth endpoints answer identically for known and unknown accounts, in content **and time**: a missing account's password is compared against a dummy hash of the configured cost; a sign-in code or password reset for a known account swallows the per-number resend limit and sends without holding the response (`OtpService.issue(…, { quiet: true })`). Sign-up: with **Text a code before creating an account** (`auth.verifyPhoneAtSignUp`) on, `POST /auth/register` answers 428 alike for a new and a taken number and texts only the new one; the account is made with the code. Off (the default until an SMS provider is connected, Q-02), it still says 409 for a taken phone or email (throttled and bot-checked). Either way, an email is reported taken only to someone who can finish sign-up. |
| Staff | Invite-only; invitee chooses their password; TOTP 2FA set up in Console → Two-factor sign-in, each code accepted once (`users.totpLastStep`, compare-and-set); **Require two-factor for the team** (`auth.requireStaffTwoFactor`) refuses every console route to an account without it, the owner included, until it is on, and cannot be switched on by someone without it (D-98); ten one-time recovery codes (~79 bits, SHA-256 at rest, shown once, each spent by compare-and-set; a new set retires the old) sign in or turn two-factor off when the phone is lost; a team manager resets a member's lost authenticator (the owner's without codes: RUNBOOK §7). Login history and last-activity; admin session revocation. Failed sign-ins recorded once per window; lockout after 8 failures per identifier **from one connection**, or 40 from all together, so a stranger cannot lock a known email out of the owner's own connection. |
| Google/social | Not in scope for v1. If added, the backend verifies the ID token itself; never accept a self-asserted identity. |
| CSRF | Bearer-token API is not cookie-ambient. The only cookie-authenticated mutations (`/auth/refresh`, `/auth/logout`) check that `Origin` is one of the allowed front-end origins; the refresh cookie is `SameSite=Lax`. No double-submit token (the Origin check is sufficient for a JSON API that ignores form posts). |

## 2. Authorization

- RBAC: permissions `resource.action`, roles are rows, presets for the ten roles, field-level permission `products.costs`.
- **Owner is never restricted; nobody grants more than they hold; nobody edits their own role/status; nobody touches a member or role holding more than they do** (`team-rules.ts`, unit-tested).
- `route-permissions.spec.ts` loads every controller and fails on: a role-named guard, a permission guard without `AuthGuard` first, a permission guarding nothing, an unguarded non-public route (public routes are an explicit allow-list).
- Customer-owned data (orders, addresses, wishlist, reviews, returns) is filtered by the owner **inside the query**; cross-customer access returns 404.
- Optional-auth routes (cart, tracking) never infer identity from client-supplied ids.

## 3. API and input security

| Area | Control |
|---|---|
| Validation | Global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`); DTO per body; phone/postcode/slug validators in `common/`. |
| Injection | Prisma parameterised queries; raw SQL only with tagged templates and listed in a spec; `*Unsafe` banned. |
| XSS | React escapes; content is structured plain-text blocks, never HTML (D-51), so nothing needs sanitising; links in blocks, banners and menus are site paths or https only; JSON-LD only through `jsonLdScript` (escapes `<`); CSP (below). |
| Headers | `helmet`; HSTS at proxy; `X-Content-Type-Options`; `Referrer-Policy: strict-origin-when-cross-origin` (storefront; the API sends `no-referrer`); `Permissions-Policy` minimal. **Every API answer is `Cache-Control: no-store`** unless its handler says otherwise: answers depend on cookies and headers a shared cache cannot see. |
| CORS | Browser uses same-origin `/backend`; API CORS allow-list = `FRONTEND_URL` only (admin tools/Swagger excepted in dev). |
| Size limits | JSON body 100 kb default; multipart per field (image 5 MB, video 25 MB, evidence 5 MB); enforced after parse by `EnforceFieldSizes`. |
| Uploads | Memory only; MIME **and** magic-byte signature check (`file-signature.ts`); allow-list per field; random keys; SVG rejected for user uploads; private bucket + 5-min signed links for evidence. |
| Rate limiting | One named throttler; stricter per-route overrides (login, OTP, reset, register, track, checkout, review, forms, newsletter, search); Redis store when `REDIS_URL`; gateway callbacks and courier webhooks `@SkipThrottle` (they are verified, not throttled). 429 with `Retry-After`. Search crawlers are not blocked (robots + normal limits). |
| Bot / abuse | Built: Cloudflare Turnstile (R-24, D-93), switched on in Settings → Integrations, verified server-side on register, password reset, sign-in code request, newsletter, custom-order inquiries and guest checkout (fails open if Cloudflare is unreachable; sign-in itself relies on throttling and lockout); duplicate-order detection (same phone + address + basket within `order.duplicateWindowMinutes` → system hold, not refusal; D-61); order risk score for cash orders (phone history of refused deliveries and rejections, many numbers from one browser, large first order, made-up name or address → score with reasons, system hold at `order.riskHoldScore`; D-91); blocklist of phones, delivery addresses and browsers that may not order cash on delivery (neutral refusal before stock is claimed; D-92); coupon per-customer limits count the same account, phone, delivery address or browser (hashed; D-94); reviews: verified purchasers auto-queue, others held for moderation + rate limit; scraping: `/products` max page size, no `ListBucket`. |
| Error output | Never forward Prisma messages/meta; only `meta.target` field names. Unknown Prisma codes are left alone → 500 without detail. |
| Logging | `redactUrl` on every URL: secret path segments, and query values for secrets and personal data (`phone`, `email`, the tracking link's `t`, search terms); bodies, headers, cookies never logged; payment payloads stored redacted. The guest cart token travels in a header, never a URL. |

### Storefront cache refresh

`POST /api/revalidate` on the web app (D-55) is called by the API only: `Authorization: Bearer <REVALIDATE_SECRET>` compared in constant
time, 404 to anyone else and while the secret is unset, and it accepts only the four known cache tags. The worst a leaked secret allows is
making the storefront re-read the API (a load nuisance, not a data exposure); rotate it on both apps together. The API never logs the URL
it calls.

### Frontend CSP

Static policy from `next.config.ts` (D-12 outcome: a per-request nonce cannot coexist with the prerendered shell, so R-01 was settled against the nonce): `script-src 'self' 'unsafe-inline'`, `connect-src 'self'`, `img-src 'self'` plus the `MEDIA_ORIGIN` origin (photos are served resized from the storefront's own `/_next/image`, whose optimizer fetches only from under `MEDIA_ORIGIN`, so it is not an open proxy, D-63), `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`. Third-party origins are added **only** for tags configured at build (`NEXT_PUBLIC_GA_ID` / `_GTM_ID` / `_META_PIXEL_ID`: googletagmanager.com and google-analytics.com; connect.facebook.net and facebook.com), and their scripts are injected **only after consent** (M-44, `lib/analytics/vendors.ts`). `https://challenges.cloudflare.com` is always in `script-src` and `frame-src` because Turnstile is switched on at run time (D-93); its script loads only on a form page while the check is on. Gateway hosts get the build-time treatment when they land.

## 4. Payments

- No card data ever touches Nasch; gateways host the entry form.
- Amount, currency and order are taken from **our** `Payment` row; the gateway's validation answer must match all three.
- Settlement is a conditional UPDATE (`status IN (UNPAID, PENDING)` → `PAID`); duplicate/racing callbacks are no-ops; the winner sends the receipt.
- `PaymentWebhookEvent` unique on `(provider, eventId)`; IPN verified (signature/`val_id` validation API), never trusted by payload alone.
- Refunds are PENDING until the gateway confirms; manual cash refunds need `payments.refund`, a reference and are audited.
- Gateway and courier credentials: `integrations` table, AES-256-GCM (`SETTINGS_ENCRYPTION_KEY`, rotation with `…_PREVIOUS` re-sealed on boot), write-only through the API, owner-only. Webhook secrets stored as digests.
- Hidden methods are refused server-side (`assertMethodOffered`).
- Reconciliation job compares gateway status queries with `Payment` rows daily and flags drift; flagged rows need a human.

## 5. Data protection

- TLS everywhere (Neon requires it; proxy terminates for the apps). Secrets only in the deployment's secret store; `.env*` git-ignored, `.env.example` documents each variable (no values).
- Database least privilege: app role with DML only; migration role separate (`DIRECT_URL`); no superuser in the app. Neon IP allow-list / project-scoped roles for CI.
- PII minimisation: analytics events carry hashed visitor/session ids, no user id, phone or email; who a browser belongs to is a separate link (`analytics_visitors`, D-114), joined only in the console's visitor reports, which need `reports.view` **and** `customers.view`; person ids in addresses are account/order/visitor-key ids, never a phone. Deleting an account deletes its links. GPC/DNT browsers are never recorded. Coco's greetings (D-117): his memory of a browser stays in that browser (`nasch.coco`, forgotten on sign-out); `POST /journey/guest` answers only for the order a browser placed as a guest, by its random 128-bit visitor id (in the body, never a URL), with an order number and stage only — no name, phone or address; guests are never recognised by IP address. Third-party analytics get no PII (no `clarity("identify")`, no user id to GA/Meta); Clarity never starts on personal pages and personal forms are masked (`data-clarity-mask`). Meta CAPI hashes per spec and only with consent.
- Consent stored independently of account (append-only rows with source, timestamp, IP hash). Promotional send paths check it; unsubscribe link in every promotion.
- Retention: audit 365 days (floor 90, deployment setting), notification bodies 90 days (sent and given-up messages deleted daily; pending ones never), OTP/session rows pruned, analytics events 13 months raw then folded into Dhaka-day totals per event and source (`analytics_daily`, no visitor/session keys or paths) every 6 hours; financial rows never deleted. Each sweep reports to `/metrics` and has a stalled-sweep alert.
- Referral rewards (D-105) are paid only for a referred first order delivered and kept for 3 days, once per referred phone and within a monthly cap per referrer. A referral code never works for its owner's account or known phones. The `?ref=` code is stored only in the visitor's browser and removed from the address bar, so it is not passed on in shared links or referrers. Reward rows go with the referrer's account when it is erased.
- "Often bought together" (D-104) is drawn from orders but shows a pair only when at least 3 different customers (phones) bought both, so no suggestion reveals what one person ordered.
- Occasion reminders (D-100) are personal (names like "Amma's birthday") and visible only to their owner. They are deleted with the account (cascade), and the erasure workflow must delete them, not tombstone them.
- Customer data export and erasure workflow (P2): erasure replaces PII with a tombstone, keeps order/financial rows (legal retention) without direct identifiers.
- Backups: Neon PITR + nightly logical dump to a separate bucket, encrypted, retained 30 days (+ monthly 12); **restore drill quarterly**, result recorded in `RUNBOOK.md`. A backup is not reliable until restored.

## 6. Audit

`audit_logs` (append-only by trigger; purge only under a session flag used by the retention sweep). Always recorded: staff login/failed login, permission and role changes, price/cost changes, inventory adjustments, order status changes and overrides, refunds, payment reconciliation, customer account changes, settings and credential changes (described in words, never the value), exports of customer data (orders, customers, newsletter: GETs, so each export writes its own entry with actor, IP and route; the order export needs `customers.export`, D-98). Entries are written before the response leaves and dropped if the request fails, except attack traces (`evenIfRequestFails`).

## 7. Supply chain and operations

`npm audit` at `critical` on shipped deps blocks CI (never `--force`); lockfiles committed; Dependabot weekly;
Docker images pinned by digest, non-root, read-only filesystem where possible; Sentry for 5xx only (no bodies/cookies/headers);
secret scanning in CI; no real payment credentials in any non-production environment, sandbox only.

## 8. Threat checklist per release

Last run 2026-12-29: `docs/SECURITY_REVIEW.md` (second run, nine defects fixed: staff two-factor never enforced and impossible to set up, two account-enumeration oracles, an Idempotency-Key that handed over another customer's order, access tokens outliving a revocation, replayable two-factor codes, unaudited personal-data exports and an order export behind a view permission, phone and tracking token echoed in error bodies, no throttle on change-password). The first run (2026-12-23) fixed an open redirect, personal data in logs and cacheable API answers. Run it again before each release.


Broken access control (cross-customer order read, staff beyond permission) · IDOR on addresses/orders/returns · price/stock/coupon tampering ·
payment callback forgery/replay · OTP abuse/SMS pumping · account enumeration · upload abuse · stored XSS in content/reviews ·
SSRF via image/webhook URLs (none fetched from user input) · log leakage · cache poisoning of user data · Open redirect on payment return URLs
(return URLs are server-built, never from the request).
