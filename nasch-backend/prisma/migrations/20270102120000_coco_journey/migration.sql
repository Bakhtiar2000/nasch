-- D-117: Coco's greetings are counted (shown, button used, hushed). No
-- BEGIN/COMMIT here: Prisma wraps it. The new values are not used in this
-- migration.

-- AlterEnum
ALTER TYPE "AnalyticsEventName" ADD VALUE 'coco_shown';
ALTER TYPE "AnalyticsEventName" ADD VALUE 'coco_clicked';
ALTER TYPE "AnalyticsEventName" ADD VALUE 'coco_hushed';
