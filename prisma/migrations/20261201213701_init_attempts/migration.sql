-- CreateTable
CREATE TABLE "attempts" (
    "id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "session_id" UUID,
    "exercise" TEXT NOT NULL,
    "level_id" TEXT NOT NULL,
    "seed" INTEGER NOT NULL,
    "generator_version" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "instrument" TEXT NOT NULL,
    "fully_correct" BOOLEAN NOT NULL,
    "response_time_ms" INTEGER NOT NULL,
    "cadence_replays" INTEGER NOT NULL,
    "question_replays" INTEGER NOT NULL,
    "answered_at" TIMESTAMPTZ(3) NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" TEXT NOT NULL,

    CONSTRAINT "attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attempt_items" (
    "attempt_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "asked" TEXT NOT NULL,
    "asked_position" INTEGER,
    "given" TEXT NOT NULL,
    "correct" BOOLEAN NOT NULL,

    CONSTRAINT "attempt_items_pkey" PRIMARY KEY ("attempt_id","position")
);

-- CreateIndex
CREATE INDEX "attempts_user_id_answered_at_idx" ON "attempts"("user_id", "answered_at");

-- CreateIndex
CREATE INDEX "attempts_user_id_level_id_idx" ON "attempts"("user_id", "level_id");

-- AddForeignKey
ALTER TABLE "attempt_items" ADD CONSTRAINT "attempt_items_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CheckConstraints: enforce domain invariants at the database boundary as well
-- as in Zod schemas (Prisma schema syntax cannot express CHECK constraints).
ALTER TABLE "attempts"
    ADD CONSTRAINT "attempts_user_id_check" CHECK (char_length("user_id") > 0),
    ADD CONSTRAINT "attempts_exercise_check" CHECK ("exercise" IN ('melody', 'harmony')),
    ADD CONSTRAINT "attempts_level_id_check" CHECK (char_length("level_id") > 0),
    ADD CONSTRAINT "attempts_seed_check" CHECK ("seed" >= 0 AND "seed" <= 2147483647),
    ADD CONSTRAINT "attempts_generator_version_check" CHECK ("generator_version" >= 1),
    ADD CONSTRAINT "attempts_key_check" CHECK (char_length("key") > 0),
    ADD CONSTRAINT "attempts_instrument_check" CHECK (char_length("instrument") > 0),
    ADD CONSTRAINT "attempts_response_time_ms_check" CHECK ("response_time_ms" >= 0),
    ADD CONSTRAINT "attempts_cadence_replays_check" CHECK ("cadence_replays" >= 0),
    ADD CONSTRAINT "attempts_question_replays_check" CHECK ("question_replays" >= 0),
    ADD CONSTRAINT "attempts_source_check" CHECK ("source" IN ('live', 'import'));

ALTER TABLE "attempt_items"
    ADD CONSTRAINT "attempt_items_position_check" CHECK ("position" >= 0),
    ADD CONSTRAINT "attempt_items_asked_check" CHECK (char_length("asked") > 0),
    ADD CONSTRAINT "attempt_items_given_check" CHECK (char_length("given") > 0);

