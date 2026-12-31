# Runbook

Operations procedures. Sections marked *not yet written* are referenced by
other documents and still to be filled in; do not assume a procedure exists
until it is written here.

## 1. Settings encryption key rotation

*Not yet written* (referenced by `DEPLOYMENT.md`).

## 2. Restore drill log

*No drill run yet.* The procedure is in `DEPLOYMENT.md` (§ restore drill); it is
blocked on database access from the build machine (OPEN_ITEMS R-12). Record each
drill here: date, source backup, duration, result, problems found.

## 3. ICU collation version after a Postgres or ICU upgrade

The product name sort keys use ICU collations (`products."sortNameBn"`
`COLLATE "bn-x-icu"`, `"sortNameEn"` `COLLATE "en-x-icu"`; D-65). When the ICU
library under Postgres changes version, its sort order can change, and the two
indexes built under the old order can return names out of order. Postgres warns
on connection or use: *"collation "bn-x-icu" has version mismatch"*.

Check:

```sql
SELECT collname, collversion, pg_collation_actual_version(oid) AS actual
FROM pg_collation WHERE collname IN ('bn-x-icu', 'en-x-icu');
```

If `collversion` and `actual` differ, rebuild the indexes (safe while serving):

```sql
REINDEX INDEX CONCURRENTLY "products_status_sortNameBn_idx";
REINDEX INDEX CONCURRENTLY "products_status_sortNameEn_idx";
```

Then record the new version so the warning stops. This needs the collation's
owner; on a managed host (Neon) that may be the provider's role, in which case
ask them, as the REINDEX above is what fixes the data:

```sql
ALTER COLLATION "bn-x-icu" REFRESH VERSION;
ALTER COLLATION "en-x-icu" REFRESH VERSION;
```

## 4. Error monitoring vendor

*Not yet written* (referenced by `src/sentry.ts`).

## 5. Shopping feeds (Google Merchant Center, Meta catalogue)

The storefront serves one feed for both vendors at `https://<site>/feeds/products.xml` (RSS 2.0, Google product
namespace; one item per live variant; D-83). It needs `SITE_URL` set to the public origin and photos served from
an absolute `S3_PUBLIC_URL` (a relative media path would give vendors addresses on the shop's own origin).

1. **Google Merchant Center** → Products → Add products → *Add products from a file* → *Enter a link to your file*,
   paste the feed URL, schedule a daily fetch (Dhaka time). Country: Bangladesh; language: English; currency BDT.
   Check Merchant Center accepts Bangladesh as a target country for free listings before relying on it.
2. **Meta Commerce Manager** → Catalogue → Data sources → *Data feed* → *Scheduled feed*, same URL, daily.
3. Diagnostics: both consoles list rejected items. Items without a photo are left out of the feed on purpose
   (both vendors reject them). A price mismatch warning means the feed was fetched across a campaign start/end;
   it clears on the next fetch (the feed is cached at most a few minutes).
4. Delivery in the feed and in product structured data is the DEFAULT shipping rate's base fee; with no DEFAULT
   rate the delivery field is left out and must be set in each vendor's console instead.

## 6. Bot check (Cloudflare Turnstile, D-93)

1. Cloudflare dashboard → Turnstile → *Add widget*: hostname = the storefront's public domain (plus `www.` if used),
   widget mode *Managed*. Copy the site key and secret key.
2. Console → Settings → Integrations → **Cloudflare Turnstile**: paste both keys, switch it on. No redeploy: the
   storefront asks `GET /bot-check` and starts showing the check on sign-up, password reset, newsletter, inquiries
   and guest checkout within minutes (the page caches the answer up to 10 minutes per visit).
3. Check: open the register page in a private window and create a test account; `nasch_bot_checks_total` on
   `/metrics` counts `passed`.
4. `result="unavailable"` rising means Cloudflare is unreachable or the secret is wrong (the API logs
   "Turnstile could not decide"); requests are being let through, so fix the secret rather than switching off.
   `result="refused"` spiking with customer complaints usually means the widget's hostname list misses the
   domain in use: add it in Cloudflare.
5. Local testing: Cloudflare's test keys — site `1x00000000000000000000AA` with secret
   `1x0000000000000000000000000000000AA` (always passes) or `2x0000000000000000000000000000000AA` (always fails).

## 7. Two-factor sign-in: a lost authenticator (D-98)

- **Anyone with their recovery codes** (shown once when two-factor was turned on; Console → Two-factor sign-in
  shows how many are left and makes a new set): sign in with **Use a recovery code**, then on Console →
  Two-factor sign-in turn it off with the password and another recovery code, and set it up again on the new
  phone. While the team must use two-factor, the console stays closed between those two steps. Nobody else
  needs to act; the owner included.
- **A team member** lost their phone and their codes: whoever manages the team opens Console → Team → **Reset** beside "2-step on".
  The member is signed out everywhere, signs in again with their password and sets two-factor up again
  (Console → Two-factor sign-in). It is audited. Nobody can reset their own or the owner's.
- **The owner** lost their phone and their recovery codes (no one in the console may touch the owner's account). Prove it is the owner first
  (in person or a call to the known number), then, with the migration role against production:

  ```sql
  BEGIN;
  UPDATE users SET "totpEnabledAt" = NULL, "totpSecretSealed" = NULL, "totpLastStep" = NULL,
         "sessionsRevokedAt" = now()
   WHERE role = 'OWNER';
  DELETE FROM two_factor_recovery_codes
   WHERE "userId" = (SELECT id FROM users WHERE role = 'OWNER');
  UPDATE refresh_sessions SET "revokedAt" = now()
   WHERE "userId" = (SELECT id FROM users WHERE role = 'OWNER') AND "revokedAt" IS NULL;
  COMMIT;
  ```

  If **Require two-factor for the team** is on, the owner's next console page asks them to enrol again. Record
  who asked, who ran it and when here.
- **Turning the requirement on**: turn two-factor on for your own account first (the save is refused otherwise),
  then Settings → **Require two-factor for the team**. From the next request, console pages refuse anyone
  without it ("Turn on two-factor sign-in before using the console"), the owner included, and point them to the
  setup page. Customers are not affected.

## 8. Texted codes: SMS pumping (SECURITY_REVIEW 2026-12-29)

Every one-time code texted (sign-in, password reset, sign-up, risky cash orders) costs money. Limits: 3 codes
per number per 10 minutes, the per-IP throttles, and **Settings → Texted codes per connection per day**
(`auth.textedCodesPerIpPerDay`, default 50; codes by email do not count). Over the cap, checkout and
"verify my phone" answer 429; sign-in codes, password reset and sign-up stay silent, so the answer never says
whether an account exists.

- **Before connecting a real SMS provider**: set a daily spend cap or low-balance alert in the provider's own
  dashboard. Our cap is per connection; someone with many addresses gets past it. Only the provider can stop
  the money.
- **Alerts**: `NaschTextedCodesSurge` (more than 200 texted in an hour) and `NaschTextedCodesCapped`
  (connections keep hitting the cap), from `nasch_otp_codes_total{channel,purpose,result}`. Tune the 200 to
  real traffic once there is some.
- **When one fires**, see who is asking (read-only):

  ```sql
  SELECT ip, purpose, count(*) AS codes, count(DISTINCT target) AS numbers
    FROM otp_challenges
   WHERE "createdAt" > now() - interval '1 hour' AND target LIKE '+%'
   GROUP BY ip, purpose ORDER BY codes DESC LIMIT 20;
  ```

  Many numbers from a few connections: lower the per-connection cap for now, and turn on the bot check
  (§6) if it is off. Many connections, each asking a little: raise `order.phoneCheckScore` (fewer orders asked
  for a code), or set it to 0 to stop checkout codes; keep **Text a code before creating an account** off until
  it calms down. Mobile carriers here put many customers behind one address, so do not leave the cap low for
  long, and never block by IP (D-92).
