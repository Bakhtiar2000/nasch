-- Name order follows each language's alphabet, not code points (D-65, R-20).
--
-- Under the database's default collation (C or a libc locale that compares
-- code points, as on Alpine and likely Neon) a Bengali name with the
-- precomposed letters ড় (U+09DC) or য় (U+09DF) sorted near the end of the
-- alphabet instead of beside ড / য, so the same name typed two ways landed in
-- two places, and accented Latin names (Éclair) sorted after Z. ICU's
-- Bengali collation fixes both and puts Bengali names before English-only ones;
-- the English key gets the English collation (Latin first).
--
-- Indexes on these columns are rebuilt by ALTER ... TYPE. After an ICU library
-- upgrade Postgres reports a collation version mismatch: REINDEX the two
-- indexes, then ALTER COLLATION ... REFRESH VERSION (docs/RUNBOOK.md).
ALTER TABLE "products" ALTER COLUMN "sortNameBn" TYPE TEXT COLLATE "bn-x-icu";
ALTER TABLE "products" ALTER COLUMN "sortNameEn" TYPE TEXT COLLATE "en-x-icu";
