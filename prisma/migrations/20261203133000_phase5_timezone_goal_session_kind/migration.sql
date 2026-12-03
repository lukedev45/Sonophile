-- Additive Phase 5 schema changes (expand-and-contract safe while Phase 4 app
-- containers are still running during migration-first deploys).

ALTER TABLE "user"
    ADD COLUMN "daily_goal" INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN "time_zone" TEXT,
    ADD CONSTRAINT "user_daily_goal_check" CHECK ("daily_goal" IN (1, 2, 3)),
    ADD CONSTRAINT "user_time_zone_check" CHECK ("time_zone" IS NULL OR char_length("time_zone") > 0);

ALTER TABLE "attempts"
    ADD COLUMN "session_kind" TEXT NOT NULL DEFAULT 'level',
    ADD COLUMN "time_zone" TEXT,
    ADD CONSTRAINT "attempts_session_kind_check" CHECK ("session_kind" IN ('level', 'review')),
    ADD CONSTRAINT "attempts_time_zone_check" CHECK ("time_zone" IS NULL OR char_length("time_zone") > 0);
