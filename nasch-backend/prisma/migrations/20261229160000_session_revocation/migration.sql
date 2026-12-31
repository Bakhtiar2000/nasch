-- Security review 2026-12-29: revoking sessions also refuses access tokens
-- already issued, and a two-factor code is accepted once only.

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "sessionsRevokedAt" TIMESTAMP(3),
ADD COLUMN     "totpLastStep" INTEGER;
