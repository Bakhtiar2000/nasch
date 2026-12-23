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
