-- CreateEnum
CREATE TYPE "RoutineReminderType" AS ENUM ('WORKOUT', 'HYDRATION', 'MEAL', 'SLEEP', 'CHECK_IN', 'HABIT');

-- CreateTable
CREATE TABLE "RoutineReminder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "activityType" "RoutineReminderType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "scheduleMode" TEXT NOT NULL DEFAULT 'FIXED_TIMES',
    "timesJson" JSONB NOT NULL DEFAULT '[]',
    "intervalMinutes" INTEGER,
    "windowStartTime" TEXT,
    "windowEndTime" TEXT,
    "leadMinutes" INTEGER NOT NULL DEFAULT 0,
    "daysOfWeek" INTEGER[] DEFAULT ARRAY[0, 1, 2, 3, 4, 5, 6]::INTEGER[],
    "startDate" TEXT,
    "recurrence" TEXT NOT NULL DEFAULT 'WEEKLY',
    "suppressIfCompleted" BOOLEAN NOT NULL DEFAULT true,
    "allowDuringQuietHours" BOOLEAN NOT NULL DEFAULT false,
    "snoozeUntil" TIMESTAMP(3),
    "targetRefType" TEXT,
    "targetRefId" TEXT,
    "targetLinkUrl" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
    "nextTriggerAt" TIMESTAMP(3),
    "lastTriggeredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoutineReminder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RoutineReminder_studentId_enabled_idx" ON "RoutineReminder"("studentId", "enabled");

-- CreateIndex
CREATE INDEX "RoutineReminder_userId_enabled_nextTriggerAt_idx" ON "RoutineReminder"("userId", "enabled", "nextTriggerAt");

-- CreateIndex
CREATE INDEX "RoutineReminder_targetRefType_targetRefId_idx" ON "RoutineReminder"("targetRefType", "targetRefId");

-- AddForeignKey
ALTER TABLE "RoutineReminder" ADD CONSTRAINT "RoutineReminder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoutineReminder" ADD CONSTRAINT "RoutineReminder_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;