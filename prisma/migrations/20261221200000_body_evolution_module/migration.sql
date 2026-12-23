-- Additive migration: Body Evolution Module (Evolução Corporal, Bioimpedância, Balanças & LGPD)
-- Preserves all existing data across all tables and enums.

ALTER TYPE "NotificationEventType" ADD VALUE IF NOT EXISTS 'WEIGHING_SCHEDULED';
ALTER TYPE "NotificationEventType" ADD VALUE IF NOT EXISTS 'BODY_ASSESSMENT_SYNCED';
ALTER TYPE "NotificationEventType" ADD VALUE IF NOT EXISTS 'BODY_COMPARISON_AVAILABLE';
ALTER TYPE "NotificationEventType" ADD VALUE IF NOT EXISTS 'SCALE_RECONNECT_NEEDED';

DO $$ BEGIN
  CREATE TYPE "BodyDataSourceType" AS ENUM (
    'MANUAL_SIMPLE',
    'MANUAL_COMPLETE',
    'PROFESSIONAL_ASSESSMENT',
    'BLUETOOTH_SCALE',
    'WITHINGS_API',
    'APPLE_HEALTHKIT',
    'ANDROID_HEALTH_CONNECT',
    'GARMIN_API',
    'OTHER_API'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "BodyMetricOrigin" AS ENUM ('MEASURED', 'ESTIMATED', 'CALCULATED', 'MANUAL');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "DeviceConnectionType" AS ENUM ('BLUETOOTH_BLE', 'CLOUD_API', 'HEALTH_PLATFORM');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "DeviceIntegrationStatus" AS ENUM (
    'CONNECTED',
    'DISCONNECTED',
    'SYNCING',
    'PERMISSION_PENDING',
    'SYNC_ERROR',
    'NOT_COMPATIBLE',
    'IN_DEVELOPMENT'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "HealthIntegrationProvider" AS ENUM (
    'WITHINGS',
    'APPLE_HEALTHKIT',
    'ANDROID_HEALTH_CONNECT',
    'GARMIN',
    'SAMSUNG_HEALTH',
    'XIAOMI_ZEPP',
    'RENPHO',
    'FITDAYS',
    'EUFY',
    'BLE_GENERIC'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "WeighingFrequency" AS ENUM ('DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY', 'CUSTOM');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "BodyMetricDefinition" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "namePt" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "altUnit" TEXT,
  "category" TEXT NOT NULL,
  "isEstimatedByDefault" BOOLEAN NOT NULL DEFAULT false,
  "isProprietaryIndex" BOOLEAN NOT NULL DEFAULT false,
  "isComparableAcrossVendors" BOOLEAN NOT NULL DEFAULT true,
  "descriptionPt" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BodyMetricDefinition_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "BodyMetricDefinition_code_key" ON "BodyMetricDefinition"("code");

CREATE TABLE IF NOT EXISTS "ConnectedDevice" (
  "id" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "manufacturer" TEXT NOT NULL,
  "model" TEXT,
  "connectionType" "DeviceConnectionType" NOT NULL,
  "status" "DeviceIntegrationStatus" NOT NULL DEFAULT 'DISCONNECTED',
  "supportedMetrics" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "externalDeviceId" TEXT,
  "bleDeviceId" TEXT,
  "isSharedScale" BOOLEAN NOT NULL DEFAULT false,
  "lastSyncedAt" TIMESTAMP(3),
  "lastError" TEXT,
  "metadataJson" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ConnectedDevice_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ConnectedDevice_studentId_connectionType_idx" ON "ConnectedDevice"("studentId", "connectionType");

CREATE TABLE IF NOT EXISTS "IntegrationConnection" (
  "id" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "provider" "HealthIntegrationProvider" NOT NULL,
  "status" "DeviceIntegrationStatus" NOT NULL DEFAULT 'DISCONNECTED',
  "externalUserId" TEXT,
  "accessTokenEncrypted" TEXT,
  "refreshTokenEncrypted" TEXT,
  "tokenExpiresAt" TIMESTAMP(3),
  "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "selectedMetrics" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "webhookSubscriptionId" TEXT,
  "lastSyncedAt" TIMESTAMP(3),
  "lastError" TEXT,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "IntegrationConnection_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "IntegrationConnection_studentId_provider_key" ON "IntegrationConnection"("studentId", "provider");
CREATE INDEX IF NOT EXISTS "IntegrationConnection_provider_externalUserId_idx" ON "IntegrationConnection"("provider", "externalUserId");

CREATE TABLE IF NOT EXISTS "BodyAssessment" (
  "id" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "recordedByUserId" TEXT,
  "recordedByRole" TEXT,
  "connectedDeviceId" TEXT,
  "integrationConnectionId" TEXT,
  "physicalAssessmentId" TEXT,
  "measuredAt" TIMESTAMP(3) NOT NULL,
  "localDate" TEXT NOT NULL,
  "syncedAt" TIMESTAMP(3),
  "weightKg" DOUBLE PRECISION NOT NULL,
  "heightCm" DOUBLE PRECISION,
  "bmi" DOUBLE PRECISION,
  "sourceType" "BodyDataSourceType" NOT NULL,
  "measurementOrigin" "BodyMetricOrigin" NOT NULL DEFAULT 'MANUAL',
  "deviceManufacturer" TEXT,
  "deviceModel" TEXT,
  "externalMeasurementId" TEXT,
  "dedupeHash" TEXT,
  "needsUserConfirmation" BOOLEAN NOT NULL DEFAULT false,
  "confirmedAt" TIMESTAMP(3),
  "notes" TEXT,
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BodyAssessment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "BodyAssessment_studentId_measuredAt_idx" ON "BodyAssessment"("studentId", "measuredAt");
CREATE INDEX IF NOT EXISTS "BodyAssessment_studentId_localDate_idx" ON "BodyAssessment"("studentId", "localDate");
CREATE INDEX IF NOT EXISTS "BodyAssessment_studentId_externalMeasurementId_idx" ON "BodyAssessment"("studentId", "externalMeasurementId");
CREATE INDEX IF NOT EXISTS "BodyAssessment_studentId_dedupeHash_idx" ON "BodyAssessment"("studentId", "dedupeHash");

CREATE TABLE IF NOT EXISTS "BodyMeasurement" (
  "id" TEXT NOT NULL,
  "assessmentId" TEXT NOT NULL,
  "metricCode" TEXT NOT NULL,
  "value" DOUBLE PRECISION NOT NULL,
  "unit" TEXT NOT NULL,
  "origin" "BodyMetricOrigin" NOT NULL,
  "manufacturerScaleTag" TEXT,
  "isProprietaryIndex" BOOLEAN NOT NULL DEFAULT false,
  "rawPayloadKey" TEXT,
  CONSTRAINT "BodyMeasurement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "BodyMeasurement_assessmentId_metricCode_key" ON "BodyMeasurement"("assessmentId", "metricCode");
CREATE INDEX IF NOT EXISTS "BodyMeasurement_metricCode_idx" ON "BodyMeasurement"("metricCode");

CREATE TABLE IF NOT EXISTS "IntegrationSyncLog" (
  "id" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "connectionId" TEXT,
  "deviceId" TEXT,
  "provider" "HealthIntegrationProvider" NOT NULL,
  "direction" TEXT NOT NULL DEFAULT 'PULL',
  "status" TEXT NOT NULL,
  "recordsReceived" INTEGER NOT NULL DEFAULT 0,
  "recordsCreated" INTEGER NOT NULL DEFAULT 0,
  "recordsDeduplicated" INTEGER NOT NULL DEFAULT 0,
  "recordsPendingConfirm" INTEGER NOT NULL DEFAULT 0,
  "errorMessage" TEXT,
  "summaryJson" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3),
  CONSTRAINT "IntegrationSyncLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "IntegrationSyncLog_studentId_startedAt_idx" ON "IntegrationSyncLog"("studentId", "startedAt");
CREATE INDEX IF NOT EXISTS "IntegrationSyncLog_connectionId_idx" ON "IntegrationSyncLog"("connectionId");

CREATE TABLE IF NOT EXISTS "WeighingSchedule" (
  "id" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "frequency" "WeighingFrequency" NOT NULL DEFAULT 'WEEKLY',
  "customIntervalDays" INTEGER,
  "daysOfWeek" INTEGER[] DEFAULT ARRAY[1]::INTEGER[],
  "timeOfDay" TEXT NOT NULL DEFAULT '07:30',
  "reminderEnabled" BOOLEAN NOT NULL DEFAULT true,
  "showHomeCard" BOOLEAN NOT NULL DEFAULT true,
  "homeCardMetricCodes" TEXT[] DEFAULT ARRAY['body_fat_pct', 'muscle_mass_kg']::TEXT[],
  "nextWeighingDate" TEXT,
  "anchorDate" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WeighingSchedule_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "WeighingSchedule_studentId_key" ON "WeighingSchedule"("studentId");

CREATE TABLE IF NOT EXISTS "HealthDataPermission" (
  "id" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "allowedCategories" TEXT[] DEFAULT ARRAY['WEIGHT', 'COMPOSITION']::TEXT[],
  "granted" BOOLEAN NOT NULL DEFAULT true,
  "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "HealthDataPermission_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "HealthDataPermission_studentId_targetType_targetId_key" ON "HealthDataPermission"("studentId", "targetType", "targetId");
CREATE INDEX IF NOT EXISTS "HealthDataPermission_studentId_granted_idx" ON "HealthDataPermission"("studentId", "granted");

CREATE TABLE IF NOT EXISTS "BodyAssessmentAuditLog" (
  "id" TEXT NOT NULL,
  "assessmentId" TEXT,
  "studentId" TEXT NOT NULL,
  "actorUserId" TEXT,
  "actorRole" TEXT,
  "action" TEXT NOT NULL,
  "beforeJson" JSONB,
  "afterJson" JSONB,
  "metadataJson" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BodyAssessmentAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "BodyAssessmentAuditLog_studentId_createdAt_idx" ON "BodyAssessmentAuditLog"("studentId", "createdAt");
CREATE INDEX IF NOT EXISTS "BodyAssessmentAuditLog_assessmentId_idx" ON "BodyAssessmentAuditLog"("assessmentId");

-- Foreign Keys (idempotent)
DO $$ BEGIN
  ALTER TABLE "ConnectedDevice" ADD CONSTRAINT "ConnectedDevice_studentId_fkey"
    FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "IntegrationConnection" ADD CONSTRAINT "IntegrationConnection_studentId_fkey"
    FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "BodyAssessment" ADD CONSTRAINT "BodyAssessment_studentId_fkey"
    FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "BodyAssessment" ADD CONSTRAINT "BodyAssessment_connectedDeviceId_fkey"
    FOREIGN KEY ("connectedDeviceId") REFERENCES "ConnectedDevice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "BodyAssessment" ADD CONSTRAINT "BodyAssessment_integrationConnectionId_fkey"
    FOREIGN KEY ("integrationConnectionId") REFERENCES "IntegrationConnection"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "BodyMeasurement" ADD CONSTRAINT "BodyMeasurement_assessmentId_fkey"
    FOREIGN KEY ("assessmentId") REFERENCES "BodyAssessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "IntegrationSyncLog" ADD CONSTRAINT "IntegrationSyncLog_studentId_fkey"
    FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "IntegrationSyncLog" ADD CONSTRAINT "IntegrationSyncLog_connectionId_fkey"
    FOREIGN KEY ("connectionId") REFERENCES "IntegrationConnection"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "IntegrationSyncLog" ADD CONSTRAINT "IntegrationSyncLog_deviceId_fkey"
    FOREIGN KEY ("deviceId") REFERENCES "ConnectedDevice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "WeighingSchedule" ADD CONSTRAINT "WeighingSchedule_studentId_fkey"
    FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "HealthDataPermission" ADD CONSTRAINT "HealthDataPermission_studentId_fkey"
    FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "BodyAssessmentAuditLog" ADD CONSTRAINT "BodyAssessmentAuditLog_studentId_fkey"
    FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "BodyAssessmentAuditLog" ADD CONSTRAINT "BodyAssessmentAuditLog_assessmentId_fkey"
    FOREIGN KEY ("assessmentId") REFERENCES "BodyAssessment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
