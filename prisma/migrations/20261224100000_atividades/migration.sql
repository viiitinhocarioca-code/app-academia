-- CreateTable
CREATE TABLE "ActivitySession" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "modality" TEXT NOT NULL,
    "title" TEXT,
    "source" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "localDate" TEXT NOT NULL,
    "durationSeconds" INTEGER,
    "movingSeconds" INTEGER,
    "distanceM" DOUBLE PRECISION,
    "calories" INTEGER,
    "caloriesSource" TEXT,
    "avgHr" INTEGER,
    "maxHr" INTEGER,
    "elevationGainM" DOUBLE PRECISION,
    "avgSpeedKmh" DOUBLE PRECISION,
    "avgPaceSecPerKm" INTEGER,
    "avgCadence" INTEGER,
    "avgPowerW" INTEGER,
    "lapsJson" JSONB,
    "hrZonesJson" JSONB,
    "routeJson" JSONB,
    "extraJson" JSONB,
    "rpe" INTEGER,
    "notes" TEXT,
    "ownerOnly" BOOLEAN NOT NULL DEFAULT false,
    "hiddenFromProfessional" BOOLEAN NOT NULL DEFAULT false,
    "routeSharedWithProfessional" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "duplicateOfId" TEXT,
    "linkedWorkoutSessionId" TEXT,
    "linkedRunningSessionId" TEXT,
    "healthDataRecordId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ActivitySession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ActivitySession_healthDataRecordId_key" ON "ActivitySession"("healthDataRecordId");

-- CreateIndex
CREATE INDEX "ActivitySession_studentId_localDate_idx" ON "ActivitySession"("studentId", "localDate");

-- CreateIndex
CREATE INDEX "ActivitySession_studentId_status_startedAt_idx" ON "ActivitySession"("studentId", "status", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ActivitySession_studentId_source_externalId_key" ON "ActivitySession"("studentId", "source", "externalId");

-- AddForeignKey
ALTER TABLE "ActivitySession" ADD CONSTRAINT "ActivitySession_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;



