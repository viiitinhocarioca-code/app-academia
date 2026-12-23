import crypto from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import type { SessionUser } from "@/lib/auth";
import { decryptSecret, encryptSecret, sha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { formatLocalDate, normalizeTimezone } from "@/lib/timezone";
import { createNotification } from "@/modules/notifications/service";
import {
  assertNutritionistOwnsPatient,
  assertTrainerOwnsStudent,
  HttpError,
} from "@/modules/tenant/guard";
import {
  assertHealthDataPermission,
  type HealthDataAccess,
  type HealthDataCategory,
} from "./access";
import { getCompatibilityMatrix } from "./compatibility-matrix";
import { isWithingsConfigured, withingsConnector } from "./connectors/withings";
import {
  BODY_METRICS_BY_CODE,
  BODY_METRICS_CATALOG,
  buildMetricSeries,
  computeBodyBmi,
  computeBodyComparison,
  computeDerivedBodyMetrics,
  computeNextWeighingDate,
  filterAssessmentsByPeriod,
  formatSourceLabelPt,
  round2,
  type BodyAssessmentDTO,
  type BodyComparisonResult,
  type BodyDataSourceType,
  type BodyMeasurementDTO,
  type BodyMeasurementInput,
  type BodyMetricOrigin,
  type BodyMetricSeriesPoint,
  type DeviceConnectionType,
  type DeviceIntegrationStatus,
  type EvolutionPeriodFilter,
  type HealthIntegrationProvider,
  type WeighingFrequency,
} from "./contracts";
import { generateBodyEvolutionPdf } from "./pdf-generator";

let definitionsSeeded = false;

/**
 * Hash determinístico para deduplicação entre Bluetooth, API e HealthKit/Health Connect.
 * Usa janela de 5 minutos e peso arredondado em 0,1 kg.
 */
export function computeAssessmentDedupeHash(
  studentId: string,
  measuredAt: Date,
  weightKg: number,
): string {
  const bucketMs = 5 * 60 * 1000;
  const bucket = Math.floor(measuredAt.getTime() / bucketMs);
  const roundedWeight = (Math.round(weightKg * 10) / 10).toFixed(1);
  return sha256(`${studentId}|${bucket}|${roundedWeight}`);
}

export async function ensureBodyMetricDefinitions(): Promise<void> {
  if (definitionsSeeded) return;
  for (const def of BODY_METRICS_CATALOG) {
    await db.bodyMetricDefinition.upsert({
      where: { code: def.code },
      update: {
        namePt: def.namePt,
        unit: def.unit,
        altUnit: def.altUnit ?? null,
        category: def.category,
        isEstimatedByDefault: def.isEstimatedByDefault,
        isProprietaryIndex: def.isProprietaryIndex,
        isComparableAcrossVendors: def.isComparableAcrossVendors,
        descriptionPt: def.descriptionPt,
        sortOrder: def.sortOrder,
      },
      create: {
        code: def.code,
        namePt: def.namePt,
        unit: def.unit,
        altUnit: def.altUnit ?? null,
        category: def.category,
        isEstimatedByDefault: def.isEstimatedByDefault,
        isProprietaryIndex: def.isProprietaryIndex,
        isComparableAcrossVendors: def.isComparableAcrossVendors,
        descriptionPt: def.descriptionPt,
        sortOrder: def.sortOrder,
      },
    });
  }
  definitionsSeeded = true;
}

type RawAssessmentRow = Prisma.BodyAssessmentGetPayload<{
  include: { measurements: true };
}>;

function serializeMeasurement(m: {
  id: string;
  metricCode: string;
  value: number;
  unit: string;
  origin: BodyMetricOrigin;
  manufacturerScaleTag: string | null;
  isProprietaryIndex: boolean;
  rawPayloadKey: string | null;
}): BodyMeasurementDTO {
  const def = BODY_METRICS_BY_CODE.get(m.metricCode);
  return {
    id: m.id,
    metricCode: m.metricCode,
    namePt: def?.namePt ?? m.metricCode,
    value: m.value,
    unit: m.unit,
    origin: m.origin,
    manufacturerScaleTag: m.manufacturerScaleTag,
    isProprietaryIndex: m.isProprietaryIndex,
    rawPayloadKey: m.rawPayloadKey,
  };
}

function serializeAssessment(row: RawAssessmentRow): BodyAssessmentDTO {
  return {
    id: row.id,
    studentId: row.studentId,
    recordedByUserId: row.recordedByUserId,
    recordedByRole: row.recordedByRole,
    connectedDeviceId: row.connectedDeviceId,
    integrationConnectionId: row.integrationConnectionId,
    physicalAssessmentId: row.physicalAssessmentId,
    measuredAt: row.measuredAt.toISOString(),
    localDate: row.localDate,
    syncedAt: row.syncedAt ? row.syncedAt.toISOString() : null,
    weightKg: row.weightKg,
    heightCm: row.heightCm,
    bmi: row.bmi,
    sourceType: row.sourceType,
    measurementOrigin: row.measurementOrigin,
    deviceManufacturer: row.deviceManufacturer,
    deviceModel: row.deviceModel,
    externalMeasurementId: row.externalMeasurementId,
    needsUserConfirmation: row.needsUserConfirmation,
    confirmedAt: row.confirmedAt ? row.confirmedAt.toISOString() : null,
    notes: row.notes,
    measurements: row.measurements.map(serializeMeasurement),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeSchedule(row: {
  id: string;
  studentId: string;
  enabled: boolean;
  frequency: WeighingFrequency;
  customIntervalDays: number | null;
  daysOfWeek: number[];
  timeOfDay: string;
  reminderEnabled: boolean;
  showHomeCard: boolean;
  homeCardMetricCodes: string[];
  nextWeighingDate: string | null;
  anchorDate: string | null;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    studentId: row.studentId,
    enabled: row.enabled,
    frequency: row.frequency,
    customIntervalDays: row.customIntervalDays,
    daysOfWeek: row.daysOfWeek,
    timeOfDay: row.timeOfDay,
    reminderEnabled: row.reminderEnabled,
    showHomeCard: row.showHomeCard,
    homeCardMetricCodes: row.homeCardMetricCodes,
    nextWeighingDate: row.nextWeighingDate,
    anchorDate: row.anchorDate,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeDevice(row: {
  id: string;
  name: string;
  manufacturer: string;
  model: string | null;
  connectionType: DeviceConnectionType;
  status: DeviceIntegrationStatus;
  supportedMetrics: string[];
  externalDeviceId: string | null;
  bleDeviceId: string | null;
  isSharedScale: boolean;
  lastSyncedAt: Date | null;
  lastError: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    name: row.name,
    manufacturer: row.manufacturer,
    model: row.model,
    connectionType: row.connectionType,
    status: row.status,
    supportedMetrics: row.supportedMetrics,
    externalDeviceId: row.externalDeviceId,
    bleDeviceId: row.bleDeviceId,
    isSharedScale: row.isSharedScale,
    lastSyncedAt: row.lastSyncedAt ? row.lastSyncedAt.toISOString() : null,
    lastError: row.lastError,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeIntegration(row: {
  id: string;
  provider: HealthIntegrationProvider;
  status: DeviceIntegrationStatus;
  externalUserId: string | null;
  scopes: string[];
  selectedMetrics: string[];
  lastSyncedAt: Date | null;
  lastError: string | null;
  revokedAt: Date | null;
  accessTokenEncrypted: string | null;
  updatedAt: Date;
}) {
  // Nunca expõe tokens criptografados ou descriptografados para o frontend.
  return {
    id: row.id,
    provider: row.provider,
    status: row.status,
    externalUserId: row.externalUserId,
    hasActiveToken: Boolean(row.accessTokenEncrypted && !row.revokedAt),
    scopes: row.scopes,
    selectedMetrics: row.selectedMetrics,
    lastSyncedAt: row.lastSyncedAt ? row.lastSyncedAt.toISOString() : null,
    lastError: row.lastError,
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function getStudentMeta(studentId: string) {
  const student = await db.studentProfile.findUnique({
    where: { id: studentId },
    select: {
      id: true,
      userId: true,
      timezone: true,
      heightCm: true,
      weightKg: true,
      user: { select: { name: true, email: true } },
    },
  });
  if (!student) {
    throw new HttpError(404, "STUDENT_NOT_FOUND", "Perfil do aluno não encontrado.");
  }
  return student;
}

export async function getOrInitWeighingSchedule(studentId: string, timezone?: string) {
  const safeTz = normalizeTimezone(timezone);
  const today = formatLocalDate(new Date(), safeTz);
  const existing = await db.weighingSchedule.findUnique({ where: { studentId } });
  if (existing) {
    if (existing.enabled) {
      const recalculated = computeNextWeighingDate(existing, today, true);
      if (recalculated && recalculated !== existing.nextWeighingDate) {
        const updated = await db.weighingSchedule.update({
          where: { studentId },
          data: { nextWeighingDate: recalculated },
        });
        return serializeSchedule(updated);
      }
    }
    return serializeSchedule(existing);
  }
  const created = await db.weighingSchedule.create({
    data: {
      studentId,
      enabled: false,
      frequency: "WEEKLY",
      daysOfWeek: [1],
      timeOfDay: "07:30",
      reminderEnabled: true,
      showHomeCard: true,
      homeCardMetricCodes: ["body_fat_pct", "muscle_mass_kg"],
      anchorDate: today,
      nextWeighingDate: null,
    },
  });
  return serializeSchedule(created);
}

async function syncProfileLatestWeight(studentId: string): Promise<void> {
  const latest = await db.bodyAssessment.findFirst({
    where: { studentId, deletedAt: null, needsUserConfirmation: false },
    orderBy: [{ measuredAt: "desc" }, { createdAt: "desc" }],
    select: { weightKg: true, heightCm: true },
  });
  if (!latest) return;
  await db.studentProfile.update({
    where: { id: studentId },
    data: {
      weightKg: latest.weightKg,
      ...(latest.heightCm ? { heightCm: Math.round(latest.heightCm) } : {}),
    },
  });
}

function getOAuthStateSecret(): Buffer {
  const raw =
    process.env.INTEGRATION_ENCRYPTION_KEY ||
    process.env.SESSION_SECRET ||
    "apexfit-local-dev-integration-key";
  return crypto.createHash("sha256").update(raw).digest();
}

export function signOAuthState(payload: { studentId: string; userId: string }): string {
  const data = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + 15 * 60_000, nonce: crypto.randomBytes(6).toString("hex") }),
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getOAuthStateSecret())
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

export function verifyOAuthState(state: string): { studentId: string; userId: string } {
  const parts = state.split(".");
  if (parts.length !== 2) {
    throw new HttpError(400, "INVALID_OAUTH_STATE", "Estado OAuth inválido.");
  }
  const [data, sig] = parts;
  const expected = crypto
    .createHmac("sha256", getOAuthStateSecret())
    .update(data)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new HttpError(400, "INVALID_OAUTH_STATE", "Assinatura do estado OAuth inválida.");
  }
  const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as {
    studentId: string;
    userId: string;
    exp: number;
  };
  if (!parsed.exp || parsed.exp < Date.now()) {
    throw new HttpError(400, "EXPIRED_OAUTH_STATE", "Autorização expirada. Tente novamente.");
  }
  return { studentId: parsed.studentId, userId: parsed.userId };
}

// ─── Card compacto na Home ───────────────────────────────────────

export async function getStudentBodyHomeCard(studentId: string) {
  const student = await getStudentMeta(studentId);
  const schedule = await getOrInitWeighingSchedule(studentId, student.timezone);

  const confirmedRows = await db.bodyAssessment.findMany({
    where: { studentId, deletedAt: null, needsUserConfirmation: false },
    orderBy: [{ measuredAt: "asc" }, { createdAt: "asc" }],
    include: { measurements: true },
  });

  const pendingConfirmCount = await db.bodyAssessment.count({
    where: { studentId, deletedAt: null, needsUserConfirmation: true },
  });

  const serialized = confirmedRows.map(serializeAssessment);
  const first = serialized[0] ?? null;
  const latest = serialized[serialized.length - 1] ?? null;
  const weightDeltaKg =
    first && latest && serialized.length >= 2
      ? round2(latest.weightKg - first.weightKg)
      : null;

  const extraMetrics: Array<{
    code: string;
    namePt: string;
    value: number;
    unit: string;
  }> = [];

  if (latest) {
    for (const code of schedule.homeCardMetricCodes.slice(0, 3)) {
      const m = latest.measurements.find((x) => x.metricCode === code);
      if (m) {
        extraMetrics.push({
          code: m.metricCode,
          namePt: m.namePt,
          value: m.value,
          unit: m.unit,
        });
      }
    }
  }

  return {
    showHomeCard: schedule.showHomeCard,
    hasRecords: Boolean(latest),
    totalRecords: serialized.length,
    pendingConfirmCount,
    initialWeightKg: first?.weightKg ?? null,
    currentWeightKg: latest?.weightKg ?? null,
    weightDeltaKg,
    lastWeighingDate: latest?.localDate ?? null,
    lastSourceLabel: latest ? formatSourceLabelPt(latest.sourceType) : null,
    nextWeighingDate: schedule.enabled ? schedule.nextWeighingDate : null,
    extraMetrics,
    sparklinePoints: serialized.slice(-8).map((a) => ({
      date: a.localDate,
      weightKg: a.weightKg,
    })),
  };
}

// ─── Visão geral completa ────────────────────────────────────────

export interface HistoryRowDTO {
  id: string;
  measuredAt: string;
  localDate: string;
  weightKg: number;
  deltaFromPreviousKg: number | null;
  isInitialRecord: boolean;
  sourceType: BodyDataSourceType;
  sourceLabel: string;
  deviceManufacturer: string | null;
  deviceModel: string | null;
  needsUserConfirmation: boolean;
  metricsCount: number;
}

export async function getStudentBodyEvolutionOverview(
  studentId: string,
  options?: {
    period?: EvolutionPeriodFilter;
    customStart?: string | null;
    customEnd?: string | null;
    metricCode?: string | null;
  },
) {
  await ensureBodyMetricDefinitions();
  const student = await getStudentMeta(studentId);
  const timezone = normalizeTimezone(student.timezone);
  const today = formatLocalDate(new Date(), timezone);
  const period: EvolutionPeriodFilter = options?.period ?? "90d";
  const selectedMetricCode =
    options?.metricCode && BODY_METRICS_BY_CODE.has(options.metricCode)
      ? options.metricCode
      : "weight_kg";

  const [allRows, schedule, devices, integrations, workoutPlans, mealPlans, permissions] =
    await Promise.all([
      db.bodyAssessment.findMany({
        where: { studentId, deletedAt: null },
        orderBy: [{ measuredAt: "desc" }, { createdAt: "desc" }],
        include: { measurements: true },
      }),
      getOrInitWeighingSchedule(studentId, timezone),
      db.connectedDevice.findMany({
        where: { studentId },
        orderBy: { createdAt: "desc" },
      }),
      db.integrationConnection.findMany({
        where: { studentId },
        orderBy: { updatedAt: "desc" },
      }),
      db.workoutPlan.findMany({
        where: { studentId },
        orderBy: { startsAt: "desc" },
        select: { id: true, name: true, startsAt: true, endsAt: true, isActive: true },
        take: 12,
      }),
      db.mealPlan.findMany({
        where: { studentId },
        orderBy: { createdAt: "desc" },
        select: { id: true, name: true, version: true, validFrom: true, validUntil: true, status: true },
        take: 12,
      }),
      getHealthDataPermissions(studentId),
    ]);

  const allDTOs = allRows.map(serializeAssessment);
  const pendingConfirmations = allDTOs.filter((a) => a.needsUserConfirmation);
  const confirmedDesc = allDTOs.filter((a) => !a.needsUserConfirmation);
  const confirmedAsc = [...confirmedDesc].reverse();

  const filteredAsc = filterAssessmentsByPeriod(
    confirmedAsc,
    period,
    options?.customStart,
    options?.customEnd,
    today,
  );

  const initial = confirmedAsc[0] ?? null;
  const latest = confirmedDesc[0] ?? null;
  const previous = confirmedDesc[1] ?? null;

  const history: HistoryRowDTO[] = confirmedDesc.map((row, idx) => {
    const older = confirmedDesc[idx + 1];
    return {
      id: row.id,
      measuredAt: row.measuredAt,
      localDate: row.localDate,
      weightKg: row.weightKg,
      deltaFromPreviousKg: older ? round2(row.weightKg - older.weightKg) : null,
      isInitialRecord: !older,
      sourceType: row.sourceType,
      sourceLabel: formatSourceLabelPt(row.sourceType),
      deviceManufacturer: row.deviceManufacturer,
      deviceModel: row.deviceModel,
      needsUserConfirmation: false,
      metricsCount: row.measurements.length,
    };
  });

  const series: BodyMetricSeriesPoint[] = buildMetricSeries(filteredAsc, selectedMetricCode);

  return {
    student: {
      id: student.id,
      name: student.user.name,
      heightCm: student.heightCm,
      timezone,
    },
    period,
    selectedMetricCode,
    summary: {
      totalConfirmed: confirmedDesc.length,
      pendingConfirmCount: pendingConfirmations.length,
      initialWeightKg: initial?.weightKg ?? null,
      initialDate: initial?.localDate ?? null,
      currentWeightKg: latest?.weightKg ?? null,
      lastWeighingDate: latest?.localDate ?? null,
      lastSourceType: latest?.sourceType ?? null,
      lastSourceLabel: latest ? formatSourceLabelPt(latest.sourceType) : null,
      totalDeltaKg:
        initial && latest && confirmedDesc.length >= 2
          ? round2(latest.weightKg - initial.weightKg)
          : null,
      deltaFromPreviousKg:
        latest && previous ? round2(latest.weightKg - previous.weightKg) : null,
      nextWeighingDate: schedule.enabled ? schedule.nextWeighingDate : null,
    },
    latestAssessment: latest,
    initialAssessment: initial,
    pendingConfirmations,
    series,
    history,
    assessments: confirmedDesc,
    schedule,
    devices: devices.map(serializeDevice),
    integrations: integrations.map(serializeIntegration),
    compatibilityMatrix: getCompatibilityMatrix({
      withingsConfigured: isWithingsConfigured(),
    }),
    withingsConfigured: isWithingsConfigured(),
    workoutPlans: workoutPlans.map((p) => ({
      id: p.id,
      name: p.name,
      startsAt: p.startsAt.toISOString().slice(0, 10),
      endsAt: p.endsAt ? p.endsAt.toISOString().slice(0, 10) : null,
      isActive: p.isActive,
    })),
    mealPlans: mealPlans.map((m) => ({
      id: m.id,
      name: m.name,
      version: m.version,
      validFrom: m.validFrom,
      validUntil: m.validUntil,
      status: m.status,
    })),
    permissions,
    metricsCatalog: BODY_METRICS_CATALOG,
  };
}

// ─── CRUD + Deduplicação + Auditoria ─────────────────────────────

export interface CreateBodyAssessmentInput {
  weightKg: number;
  heightCm?: number | null;
  measuredAt?: Date | string;
  sourceType?: BodyDataSourceType;
  measurementOrigin?: BodyMetricOrigin;
  deviceManufacturer?: string | null;
  deviceModel?: string | null;
  connectedDeviceId?: string | null;
  integrationConnectionId?: string | null;
  physicalAssessmentId?: string | null;
  externalMeasurementId?: string | null;
  notes?: string | null;
  measurements?: BodyMeasurementInput[];
  needsUserConfirmation?: boolean;
}

export async function createBodyAssessment(
  actor: Pick<SessionUser, "id" | "role"> | { id: string | null; role: string },
  studentId: string,
  input: CreateBodyAssessmentInput,
): Promise<{ assessment: BodyAssessmentDTO; deduplicated: boolean }> {
  await ensureBodyMetricDefinitions();
  if (!Number.isFinite(input.weightKg) || input.weightKg < 15 || input.weightKg > 450) {
    throw new HttpError(400, "INVALID_WEIGHT", "Peso corporal deve estar entre 15 kg e 450 kg.");
  }

  const student = await getStudentMeta(studentId);
  const timezone = normalizeTimezone(student.timezone);
  const measuredAt = input.measuredAt ? new Date(input.measuredAt) : new Date();
  if (Number.isNaN(measuredAt.getTime())) {
    throw new HttpError(400, "INVALID_DATE", "Data/horário da medição inválido.");
  }
  const localDate = formatLocalDate(measuredAt, timezone);
  const sourceType: BodyDataSourceType = input.sourceType ?? "MANUAL_SIMPLE";
  const isAutomaticSource =
    sourceType === "BLUETOOTH_SCALE" ||
    sourceType === "WITHINGS_API" ||
    sourceType === "APPLE_HEALTHKIT" ||
    sourceType === "ANDROID_HEALTH_CONNECT" ||
    sourceType === "GARMIN_API" ||
    sourceType === "OTHER_API";

  const measurementOrigin: BodyMetricOrigin =
    input.measurementOrigin ??
    (sourceType === "MANUAL_SIMPLE" || sourceType === "MANUAL_COMPLETE"
      ? "MANUAL"
      : "MEASURED");

  const dedupeHash = computeAssessmentDedupeHash(studentId, measuredAt, input.weightKg);

  // Deduplicação estrita por externalMeasurementId ou hash temporal de 5 min + peso arredondado
  if (input.externalMeasurementId) {
    const dupExt = await db.bodyAssessment.findFirst({
      where: {
        studentId,
        externalMeasurementId: input.externalMeasurementId,
        deletedAt: null,
      },
      include: { measurements: true },
    });
    if (dupExt) {
      return { assessment: serializeAssessment(dupExt), deduplicated: true };
    }
  }

  if (isAutomaticSource) {
    const dupHash = await db.bodyAssessment.findFirst({
      where: { studentId, dedupeHash, deletedAt: null },
      include: { measurements: true },
    });
    if (dupHash) {
      return { assessment: serializeAssessment(dupHash), deduplicated: true };
    }
  }

  // Verifica se a balança é compartilhada por familiares
  let isSharedScale = false;
  if (input.connectedDeviceId) {
    const dev = await db.connectedDevice.findFirst({
      where: { id: input.connectedDeviceId, studentId },
      select: { isSharedScale: true },
    });
    isSharedScale = Boolean(dev?.isSharedScale);
  }
  const needsUserConfirmation =
    input.needsUserConfirmation ?? (isAutomaticSource && isSharedScale);

  const effectiveHeightCm =
    input.heightCm !== undefined && input.heightCm !== null
      ? input.heightCm
      : student.heightCm ?? null;

  const cleanInputs: BodyMeasurementInput[] = (input.measurements ?? []).filter(
    (m) =>
      BODY_METRICS_BY_CODE.has(m.metricCode) &&
      m.metricCode !== "weight_kg" &&
      m.metricCode !== "height_cm" &&
      Number.isFinite(m.value),
  );

  const { bmi, derived } = computeDerivedBodyMetrics(
    input.weightKg,
    effectiveHeightCm,
    cleanInputs,
  );
  const allMeasurements = [...cleanInputs, ...derived];

  const created = await db.bodyAssessment.create({
    data: {
      studentId,
      recordedByUserId: actor.id,
      recordedByRole: actor.role,
      connectedDeviceId: input.connectedDeviceId ?? null,
      integrationConnectionId: input.integrationConnectionId ?? null,
      physicalAssessmentId: input.physicalAssessmentId ?? null,
      measuredAt,
      localDate,
      syncedAt: isAutomaticSource ? new Date() : null,
      weightKg: round2(input.weightKg),
      heightCm: effectiveHeightCm !== null ? round2(effectiveHeightCm) : null,
      bmi,
      sourceType,
      measurementOrigin,
      deviceManufacturer: input.deviceManufacturer?.trim() || null,
      deviceModel: input.deviceModel?.trim() || null,
      externalMeasurementId: input.externalMeasurementId ?? null,
      dedupeHash,
      needsUserConfirmation,
      confirmedAt: needsUserConfirmation ? null : new Date(),
      notes: input.notes?.trim() || null,
      measurements: {
        create: allMeasurements.map((m) => {
          const def = BODY_METRICS_BY_CODE.get(m.metricCode);
          return {
            metricCode: m.metricCode,
            value: round2(m.value),
            unit: m.unit || def?.unit || "",
            origin:
              m.origin ??
              (def?.isEstimatedByDefault ? "ESTIMATED" : measurementOrigin),
            manufacturerScaleTag:
              m.manufacturerScaleTag ?? (input.deviceManufacturer?.trim() || null),
            isProprietaryIndex: Boolean(def?.isProprietaryIndex),
            rawPayloadKey: m.rawPayloadKey ?? null,
          };
        }),
      },
    },
    include: { measurements: true },
  });

  await db.bodyAssessmentAuditLog.create({
    data: {
      assessmentId: created.id,
      studentId,
      actorUserId: actor.id,
      actorRole: actor.role,
      action: needsUserConfirmation ? "CREATED_PENDING_CONFIRMATION" : "CREATED",
      afterJson: serializeAssessment(created) as unknown as Prisma.InputJsonValue,
    },
  });

  if (!needsUserConfirmation) {
    await syncProfileLatestWeight(studentId);
  }

  // Notificações neutras (nunca cobram ou incentivam perda rápida)
  try {
    if (isAutomaticSource) {
      await createNotification({
        userId: student.userId,
        type: "BODY_ASSESSMENT_SYNCED",
        title: needsUserConfirmation
          ? "Nova leitura aguardando confirmação"
          : "Nova avaliação corporal sincronizada",
        body: needsUserConfirmation
          ? `Recebemos uma medição de ${round2(input.weightKg)} kg da balança compartilhada. Confirme se ela é sua.`
          : `Sua medição de ${round2(input.weightKg)} kg (${formatSourceLabelPt(sourceType)}) foi salva no histórico.`,
        linkUrl: needsUserConfirmation
          ? `/app/evolucao-corporal/${created.id}`
          : "/app/evolucao-corporal",
        dedupeKey: `body-sync:${created.id}`,
        timeZone: timezone,
      });
    }

    if (!needsUserConfirmation) {
      const confirmedCount = await db.bodyAssessment.count({
        where: { studentId, deletedAt: null, needsUserConfirmation: false },
      });
      if (confirmedCount >= 2) {
        await createNotification({
          userId: student.userId,
          type: "BODY_COMPARISON_AVAILABLE",
          title: "Seu comparativo corporal está disponível",
          body: "Você já possui avaliações registradas para comparar indicadores ao longo do tempo.",
          linkUrl: "/app/evolucao-corporal?tab=comparativo",
          dedupeKey: `body-compare-ready:${studentId}:${confirmedCount === 2 ? "first" : localDate}`,
          timeZone: timezone,
        });
      }
    }
  } catch {
    // falha de notificação não invalida o registro salvo
  }

  return { assessment: serializeAssessment(created), deduplicated: false };
}

export async function getBodyAssessmentDetail(
  actor: SessionUser,
  assessmentId: string,
) {
  const row = await db.bodyAssessment.findUnique({
    where: { id: assessmentId },
    include: {
      measurements: true,
      auditLogs: { orderBy: { createdAt: "desc" }, take: 30 },
    },
  });
  if (!row || row.deletedAt) {
    throw new HttpError(404, "ASSESSMENT_NOT_FOUND", "Registro corporal não encontrado.");
  }

  const access = await assertBodyDataActor(actor, row.studentId);

  return {
    assessment: limitAssessment(serializeAssessment(row), access),
    auditLogs: row.auditLogs.map((l) => ({
      id: l.id,
      action: l.action,
      actorRole: l.actorRole,
      createdAt: l.createdAt.toISOString(),
    })),
  };
}

export async function updateBodyAssessment(
  actor: SessionUser,
  assessmentId: string,
  input: {
    weightKg?: number;
    heightCm?: number | null;
    measuredAt?: string;
    notes?: string | null;
    connectedDeviceId?: string | null;
    confirmMeasurement?: boolean;
    measurements?: BodyMeasurementInput[];
  },
): Promise<BodyAssessmentDTO> {
  const existing = await db.bodyAssessment.findUnique({
    where: { id: assessmentId },
    include: { measurements: true },
  });
  if (!existing || existing.deletedAt) {
    throw new HttpError(404, "ASSESSMENT_NOT_FOUND", "Registro corporal não encontrado.");
  }
  const access = await assertBodyDataActor(actor, existing.studentId);
  if (access && input.confirmMeasurement) {
    throw new HttpError(403, "STUDENT_CONFIRMATION_REQUIRED", "Somente o aluno confirma esta medição.");
  }

  const before = serializeAssessment(existing);
  const student = await getStudentMeta(existing.studentId);
  const timezone = normalizeTimezone(student.timezone);

  const nextWeight = input.weightKg !== undefined ? round2(input.weightKg) : existing.weightKg;
  if (!Number.isFinite(nextWeight) || nextWeight < 15 || nextWeight > 450) {
    throw new HttpError(400, "INVALID_WEIGHT", "Peso corporal inválido.");
  }
  const nextHeight =
    input.heightCm !== undefined
      ? input.heightCm === null
        ? null
        : round2(input.heightCm)
      : existing.heightCm;
  const nextMeasuredAt = input.measuredAt ? new Date(input.measuredAt) : existing.measuredAt;
  const nextLocalDate = formatLocalDate(nextMeasuredAt, timezone);
  const nextBmi = computeBodyBmi(nextWeight, nextHeight);

  let nextDeviceId = existing.connectedDeviceId;
  let nextManufacturer = existing.deviceManufacturer;
  let nextModel = existing.deviceModel;
  if (input.connectedDeviceId !== undefined) {
    if (input.connectedDeviceId === null) {
      nextDeviceId = null;
    } else {
      const dev = await db.connectedDevice.findFirst({
        where: { id: input.connectedDeviceId, studentId: existing.studentId },
      });
      if (!dev) {
        throw new HttpError(404, "DEVICE_NOT_FOUND", "Dispositivo informado não encontrado.");
      }
      nextDeviceId = dev.id;
      nextManufacturer = dev.manufacturer;
      nextModel = dev.model;
    }
  }

  const confirming = Boolean(input.confirmMeasurement && existing.needsUserConfirmation);

  await db.$transaction(async (tx) => {
    await tx.bodyAssessment.update({
      where: { id: assessmentId },
      data: {
        weightKg: nextWeight,
        heightCm: nextHeight,
        bmi: nextBmi,
        measuredAt: nextMeasuredAt,
        localDate: nextLocalDate,
        dedupeHash: computeAssessmentDedupeHash(
          existing.studentId,
          nextMeasuredAt,
          nextWeight,
        ),
        connectedDeviceId: nextDeviceId,
        deviceManufacturer: nextManufacturer,
        deviceModel: nextModel,
        notes: input.notes !== undefined ? input.notes?.trim() || null : existing.notes,
        needsUserConfirmation: confirming ? false : existing.needsUserConfirmation,
        confirmedAt: confirming ? new Date() : existing.confirmedAt,
      },
    });

    if (input.measurements !== undefined && (!access || access.composition)) {
      const cleanInputs = input.measurements.filter(
        (m) =>
          BODY_METRICS_BY_CODE.has(m.metricCode) &&
          m.metricCode !== "weight_kg" &&
          m.metricCode !== "height_cm" &&
          Number.isFinite(m.value),
      );
      const { derived } = computeDerivedBodyMetrics(nextWeight, nextHeight, cleanInputs);
      const all = [...cleanInputs, ...derived];

      await tx.bodyMeasurement.deleteMany({ where: { assessmentId } });
      if (all.length > 0) {
        await tx.bodyMeasurement.createMany({
          data: all.map((m) => {
            const def = BODY_METRICS_BY_CODE.get(m.metricCode);
            return {
              assessmentId,
              metricCode: m.metricCode,
              value: round2(m.value),
              unit: m.unit || def?.unit || "",
              origin: m.origin ?? (def?.isEstimatedByDefault ? "ESTIMATED" : "MANUAL"),
              manufacturerScaleTag: m.manufacturerScaleTag ?? nextManufacturer,
              isProprietaryIndex: Boolean(def?.isProprietaryIndex),
              rawPayloadKey: m.rawPayloadKey ?? null,
            };
          }),
        });
      }
    }
  });

  const updated = await db.bodyAssessment.findUniqueOrThrow({
    where: { id: assessmentId },
    include: { measurements: true },
  });
  const after = serializeAssessment(updated);

  await db.bodyAssessmentAuditLog.create({
    data: {
      assessmentId,
      studentId: existing.studentId,
      actorUserId: actor.id,
      actorRole: actor.role,
      action: confirming ? "CONFIRMED_SHARED_READING" : "UPDATED",
      beforeJson: before as unknown as Prisma.InputJsonValue,
      afterJson: after as unknown as Prisma.InputJsonValue,
    },
  });

  await syncProfileLatestWeight(existing.studentId);
  return limitAssessment(after, access);
}

export async function deleteBodyAssessment(
  actor: SessionUser,
  assessmentId: string,
): Promise<{ ok: true }> {
  const existing = await db.bodyAssessment.findUnique({
    where: { id: assessmentId },
    include: { measurements: true },
  });
  if (!existing || existing.deletedAt) {
    throw new HttpError(404, "ASSESSMENT_NOT_FOUND", "Registro corporal não encontrado.");
  }
  if (await assertBodyDataActor(actor, existing.studentId)) {
    throw new HttpError(403, "FORBIDDEN_ROLE", "Somente o aluno pode excluir esta medição.");
  }

  await db.bodyAssessment.update({
    where: { id: assessmentId },
    data: { deletedAt: new Date() },
  });

  await db.bodyAssessmentAuditLog.create({
    data: {
      assessmentId,
      studentId: existing.studentId,
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "DELETED",
      beforeJson: serializeAssessment(existing) as unknown as Prisma.InputJsonValue,
    },
  });

  await syncProfileLatestWeight(existing.studentId);
  return { ok: true };
}

// ─── Comparativos (Livre, Protocolo de Treino e Plano Alimentar) ──

export async function compareBodyAssessments(
  studentId: string,
  baselineId: string,
  currentId: string,
): Promise<BodyComparisonResult> {
  const [a, b] = await Promise.all([
    db.bodyAssessment.findFirst({
      where: { id: baselineId, studentId, deletedAt: null },
      include: { measurements: true },
    }),
    db.bodyAssessment.findFirst({
      where: { id: currentId, studentId, deletedAt: null },
      include: { measurements: true },
    }),
  ]);
  if (!a || !b) {
    throw new HttpError(404, "ASSESSMENT_NOT_FOUND", "Avaliações selecionadas não encontradas.");
  }
  return computeBodyComparison(serializeAssessment(a), serializeAssessment(b));
}

export async function compareByWorkoutProtocol(studentId: string, workoutPlanId: string) {
  const plan = await db.workoutPlan.findFirst({
    where: { id: workoutPlanId, studentId },
    select: { id: true, name: true, startsAt: true, endsAt: true },
  });
  if (!plan) {
    throw new HttpError(404, "PLAN_NOT_FOUND", "Protocolo de treino não encontrado.");
  }
  const startDate = plan.startsAt.toISOString().slice(0, 10);
  const endDate = plan.endsAt ? plan.endsAt.toISOString().slice(0, 10) : "9999-12-31";
  const rows = await db.bodyAssessment.findMany({
    where: {
      studentId,
      deletedAt: null,
      needsUserConfirmation: false,
      localDate: { gte: startDate, lte: endDate },
    },
    orderBy: [{ measuredAt: "asc" }],
    include: { measurements: true },
  });
  const dtos = rows.map(serializeAssessment);
  return {
    scopeLabel: `Protocolo: ${plan.name}`,
    startDate,
    endDate: plan.endsAt ? endDate : null,
    count: dtos.length,
    comparison:
      dtos.length >= 2 ? computeBodyComparison(dtos[0], dtos[dtos.length - 1]) : null,
  };
}

export async function compareByNutritionPlan(studentId: string, mealPlanId: string) {
  const plan = await db.mealPlan.findFirst({
    where: { id: mealPlanId, studentId },
    select: { id: true, name: true, version: true, validFrom: true, validUntil: true, createdAt: true },
  });
  if (!plan) {
    throw new HttpError(404, "MEAL_PLAN_NOT_FOUND", "Plano alimentar não encontrado.");
  }
  const startDate = plan.validFrom || plan.createdAt.toISOString().slice(0, 10);
  const endDate = plan.validUntil || "9999-12-31";
  const rows = await db.bodyAssessment.findMany({
    where: {
      studentId,
      deletedAt: null,
      needsUserConfirmation: false,
      localDate: { gte: startDate, lte: endDate },
    },
    orderBy: [{ measuredAt: "asc" }],
    include: { measurements: true },
  });
  const dtos = rows.map(serializeAssessment);
  return {
    scopeLabel: `Plano alimentar: ${plan.name} (v${plan.version})`,
    startDate,
    endDate: plan.validUntil,
    count: dtos.length,
    comparison:
      dtos.length >= 2 ? computeBodyComparison(dtos[0], dtos[dtos.length - 1]) : null,
  };
}

// ─── Agenda de Pesagem e Preferências da Home ────────────────────

export async function upsertWeighingSchedule(
  studentId: string,
  input: {
    enabled?: boolean;
    frequency?: WeighingFrequency;
    customIntervalDays?: number | null;
    daysOfWeek?: number[];
    timeOfDay?: string;
    reminderEnabled?: boolean;
    showHomeCard?: boolean;
    homeCardMetricCodes?: string[];
  },
) {
  const student = await getStudentMeta(studentId);
  const timezone = normalizeTimezone(student.timezone);
  const today = formatLocalDate(new Date(), timezone);
  const current = await getOrInitWeighingSchedule(studentId, timezone);

  const enabled = input.enabled ?? current.enabled;
  const frequency = input.frequency ?? current.frequency;
  const customIntervalDays =
    input.customIntervalDays !== undefined
      ? input.customIntervalDays
      : current.customIntervalDays;
  const daysOfWeek = (input.daysOfWeek ?? current.daysOfWeek).filter(
    (d) => Number.isInteger(d) && d >= 0 && d <= 6,
  );
  const homeCardMetricCodes = (input.homeCardMetricCodes ?? current.homeCardMetricCodes)
    .filter((c) => BODY_METRICS_BY_CODE.has(c) && c !== "weight_kg")
    .slice(0, 3);

  const nextWeighingDate = enabled
    ? computeNextWeighingDate(
        {
          enabled,
          frequency,
          customIntervalDays,
          daysOfWeek,
          anchorDate: current.anchorDate ?? today,
        },
        today,
        true,
      )
    : null;

  const updated = await db.weighingSchedule.upsert({
    where: { studentId },
    create: {
      studentId,
      enabled,
      frequency,
      customIntervalDays,
      daysOfWeek: daysOfWeek.length > 0 ? daysOfWeek : [1],
      timeOfDay: input.timeOfDay ?? current.timeOfDay,
      reminderEnabled: input.reminderEnabled ?? current.reminderEnabled,
      showHomeCard: input.showHomeCard ?? current.showHomeCard,
      homeCardMetricCodes,
      anchorDate: today,
      nextWeighingDate,
    },
    update: {
      enabled,
      frequency,
      customIntervalDays,
      daysOfWeek: daysOfWeek.length > 0 ? daysOfWeek : [1],
      timeOfDay: input.timeOfDay ?? current.timeOfDay,
      reminderEnabled: input.reminderEnabled ?? current.reminderEnabled,
      showHomeCard: input.showHomeCard ?? current.showHomeCard,
      homeCardMetricCodes,
      nextWeighingDate,
    },
  });

  if (enabled && nextWeighingDate === today && updated.reminderEnabled) {
    try {
      await createNotification({
        userId: student.userId,
        type: "WEIGHING_SCHEDULED",
        title: "Sua pesagem está programada para hoje",
        body: `Lembrete de pesagem corporal (${updated.timeOfDay}).`,
        linkUrl: "/app/evolucao-corporal?action=weigh",
        dedupeKey: `weighing-due:${studentId}:${today}`,
        timeZone: timezone,
      });
    } catch {
      // ignora
    }
  }

  return serializeSchedule(updated);
}

// ─── Dispositivos & Integrações ──────────────────────────────────

export async function listDevicesAndIntegrations(studentId: string) {
  const [devices, integrations, syncLogs] = await Promise.all([
    db.connectedDevice.findMany({
      where: { studentId },
      orderBy: { createdAt: "desc" },
    }),
    db.integrationConnection.findMany({
      where: { studentId },
      orderBy: { updatedAt: "desc" },
    }),
    db.integrationSyncLog.findMany({
      where: { studentId },
      orderBy: { startedAt: "desc" },
      take: 20,
    }),
  ]);

  return {
    devices: devices.map(serializeDevice),
    integrations: integrations.map(serializeIntegration),
    syncLogs: syncLogs.map((l) => ({
      id: l.id,
      provider: l.provider,
      direction: l.direction,
      status: l.status,
      recordsReceived: l.recordsReceived,
      recordsCreated: l.recordsCreated,
      recordsDeduplicated: l.recordsDeduplicated,
      recordsPendingConfirm: l.recordsPendingConfirm,
      errorMessage: l.errorMessage,
      startedAt: l.startedAt.toISOString(),
      finishedAt: l.finishedAt ? l.finishedAt.toISOString() : null,
    })),
    compatibilityMatrix: getCompatibilityMatrix({
      withingsConfigured: isWithingsConfigured(),
    }),
    withingsConfigured: isWithingsConfigured(),
  };
}

export async function registerConnectedDevice(
  studentId: string,
  input: {
    name: string;
    manufacturer: string;
    model?: string | null;
    connectionType: DeviceConnectionType;
    status?: DeviceIntegrationStatus;
    supportedMetrics?: string[];
    bleDeviceId?: string | null;
    externalDeviceId?: string | null;
    isSharedScale?: boolean;
  },
) {
  const created = await db.connectedDevice.create({
    data: {
      studentId,
      name: input.name.trim(),
      manufacturer: input.manufacturer.trim(),
      model: input.model?.trim() || null,
      connectionType: input.connectionType,
      status: input.status ?? "CONNECTED",
      supportedMetrics: input.supportedMetrics ?? ["weight_kg"],
      bleDeviceId: input.bleDeviceId ?? null,
      externalDeviceId: input.externalDeviceId ?? null,
      isSharedScale: Boolean(input.isSharedScale),
      lastSyncedAt: new Date(),
    },
  });
  return serializeDevice(created);
}

export async function updateConnectedDevice(
  studentId: string,
  deviceId: string,
  input: {
    name?: string;
    isSharedScale?: boolean;
    status?: DeviceIntegrationStatus;
  },
) {
  const existing = await db.connectedDevice.findFirst({
    where: { id: deviceId, studentId },
  });
  if (!existing) {
    throw new HttpError(404, "DEVICE_NOT_FOUND", "Dispositivo não encontrado.");
  }
  const updated = await db.connectedDevice.update({
    where: { id: deviceId },
    data: {
      name: input.name?.trim() || existing.name,
      isSharedScale:
        input.isSharedScale !== undefined ? input.isSharedScale : existing.isSharedScale,
      status: input.status ?? existing.status,
    },
  });
  return serializeDevice(updated);
}

export async function disconnectDevice(studentId: string, deviceId: string) {
  const existing = await db.connectedDevice.findFirst({
    where: { id: deviceId, studentId },
  });
  if (!existing) {
    throw new HttpError(404, "DEVICE_NOT_FOUND", "Dispositivo não encontrado.");
  }
  const updated = await db.connectedDevice.update({
    where: { id: deviceId },
    data: { status: "DISCONNECTED" },
  });
  return serializeDevice(updated);
}

export async function syncBleReading(
  actor: SessionUser,
  studentId: string,
  input: {
    bleDeviceId: string;
    deviceName: string;
    manufacturer: string;
    weightKg: number;
    heightCm?: number | null;
    measuredAt?: string;
    measurements?: BodyMeasurementInput[];
    isSharedScale?: boolean;
  },
) {
  let device = await db.connectedDevice.findFirst({
    where: { studentId, bleDeviceId: input.bleDeviceId },
  });

  if (!device) {
    device = await db.connectedDevice.create({
      data: {
        studentId,
        name: input.deviceName.trim() || "Balança Bluetooth",
        manufacturer: input.manufacturer.trim() || "Balança BLE (GATT)",
        connectionType: "BLUETOOTH_BLE",
        status: "CONNECTED",
        bleDeviceId: input.bleDeviceId,
        supportedMetrics: [
          "weight_kg",
          ...(input.measurements?.map((m) => m.metricCode) ?? []),
        ],
        isSharedScale: Boolean(input.isSharedScale),
        lastSyncedAt: new Date(),
      },
    });
  } else {
    device = await db.connectedDevice.update({
      where: { id: device.id },
      data: {
        status: "CONNECTED",
        lastSyncedAt: new Date(),
        lastError: null,
      },
    });
  }

  const res = await createBodyAssessment(actor, studentId, {
    weightKg: input.weightKg,
    heightCm: input.heightCm ?? null,
    measuredAt: input.measuredAt ?? new Date().toISOString(),
    sourceType: "BLUETOOTH_SCALE",
    measurementOrigin: "MEASURED",
    deviceManufacturer: device.manufacturer,
    deviceModel: device.model,
    connectedDeviceId: device.id,
    measurements: input.measurements ?? [],
    needsUserConfirmation: device.isSharedScale,
  });

  await db.integrationSyncLog.create({
    data: {
      studentId,
      deviceId: device.id,
      provider: "BLE_GENERIC",
      direction: "PUSH",
      status: res.deduplicated ? "DEDUPLICATED" : "OK",
      recordsReceived: 1,
      recordsCreated: res.deduplicated ? 0 : 1,
      recordsDeduplicated: res.deduplicated ? 1 : 0,
      recordsPendingConfirm: res.assessment.needsUserConfirmation ? 1 : 0,
      finishedAt: new Date(),
    },
  });

  return { device: serializeDevice(device), ...res };
}

// ─── Withings OAuth 2.0 ──────────────────────────────────────────

export function buildWithingsAuthRedirect(studentId: string, userId: string, origin: string) {
  if (!withingsConnector.isConfigured()) {
    throw new HttpError(
      503,
      "WITHINGS_NOT_CONFIGURED",
      "Integração Withings aguarda credenciais OAuth (WITHINGS_CLIENT_ID e WITHINGS_CLIENT_SECRET) no servidor.",
    );
  }
  const state = signOAuthState({ studentId, userId });
  const redirectUri = `${origin}/api/student/body-evolution/integrations/withings/callback`;
  return withingsConnector.getAuthorizationUrl!(state, redirectUri);
}

export async function handleWithingsCallback(
  code: string,
  state: string,
  origin: string,
) {
  const { studentId, userId } = verifyOAuthState(state);
  const redirectUri = `${origin}/api/student/body-evolution/integrations/withings/callback`;
  const tokens = await withingsConnector.exchangeAuthorizationCode!(code, redirectUri);

  const connection = await db.integrationConnection.upsert({
    where: { studentId_provider: { studentId, provider: "WITHINGS" } },
    create: {
      studentId,
      provider: "WITHINGS",
      status: "CONNECTED",
      externalUserId: tokens.externalUserId,
      accessTokenEncrypted: encryptSecret(tokens.accessToken),
      refreshTokenEncrypted: encryptSecret(tokens.refreshToken),
      tokenExpiresAt: tokens.expiresAt,
      scopes: tokens.scopes,
      selectedMetrics: [
        "weight_kg",
        "body_fat_pct",
        "lean_mass_kg",
        "muscle_mass_kg",
        "body_water",
        "bone_mass_kg",
        "heart_rate_bpm",
      ],
      revokedAt: null,
      lastError: null,
    },
    update: {
      status: "CONNECTED",
      externalUserId: tokens.externalUserId,
      accessTokenEncrypted: encryptSecret(tokens.accessToken),
      refreshTokenEncrypted: encryptSecret(tokens.refreshToken),
      tokenExpiresAt: tokens.expiresAt,
      scopes: tokens.scopes,
      revokedAt: null,
      lastError: null,
    },
  });

  await syncWithingsNow({ id: userId, role: "STUDENT" }, studentId);
  return serializeIntegration(connection);
}

export async function syncWithingsNow(
  actor: { id: string | null; role: string },
  studentId: string,
) {
  if (!withingsConnector.isConfigured()) {
    throw new HttpError(
      503,
      "WITHINGS_NOT_CONFIGURED",
      "Integração Withings aguarda credenciais OAuth no servidor.",
    );
  }
  const connection = await db.integrationConnection.findUnique({
    where: { studentId_provider: { studentId, provider: "WITHINGS" } },
  });
  if (!connection || connection.revokedAt || !connection.accessTokenEncrypted) {
    throw new HttpError(404, "WITHINGS_NOT_CONNECTED", "Conta Withings não está conectada.");
  }

  let accessToken = decryptSecret(connection.accessTokenEncrypted);
  if (
    connection.tokenExpiresAt &&
    connection.tokenExpiresAt.getTime() <= Date.now() + 60_000 &&
    connection.refreshTokenEncrypted
  ) {
    const refreshed = await withingsConnector.refreshAccessToken!(
      decryptSecret(connection.refreshTokenEncrypted),
    );
    accessToken = refreshed.accessToken;
    await db.integrationConnection.update({
      where: { id: connection.id },
      data: {
        accessTokenEncrypted: encryptSecret(refreshed.accessToken),
        refreshTokenEncrypted: encryptSecret(refreshed.refreshToken),
        tokenExpiresAt: refreshed.expiresAt,
      },
    });
  }

  const since = connection.lastSyncedAt
    ? new Date(connection.lastSyncedAt.getTime() - 86_400_000)
    : undefined;
  const rows = await withingsConnector.fetchMeasurements!({ accessToken, since });

  let createdCount = 0;
  let dedupeCount = 0;
  let pendingCount = 0;

  for (const item of rows) {
    const res = await createBodyAssessment(actor, studentId, {
      weightKg: item.weightKg,
      heightCm: item.heightCm ?? null,
      measuredAt: item.measuredAt,
      sourceType: "WITHINGS_API",
      measurementOrigin: "MEASURED",
      deviceManufacturer: item.deviceManufacturer,
      deviceModel: item.deviceModel ?? null,
      integrationConnectionId: connection.id,
      externalMeasurementId: item.externalMeasurementId,
      measurements: item.measurements,
    });
    if (res.deduplicated) dedupeCount++;
    else {
      createdCount++;
      if (res.assessment.needsUserConfirmation) pendingCount++;
    }
  }

  await db.integrationConnection.update({
    where: { id: connection.id },
    data: { status: "CONNECTED", lastSyncedAt: new Date(), lastError: null },
  });

  const syncLog = await db.integrationSyncLog.create({
    data: {
      studentId,
      connectionId: connection.id,
      provider: "WITHINGS",
      direction: "PULL",
      status: "OK",
      recordsReceived: rows.length,
      recordsCreated: createdCount,
      recordsDeduplicated: dedupeCount,
      recordsPendingConfirm: pendingCount,
      finishedAt: new Date(),
    },
  });

  return {
    recordsReceived: rows.length,
    recordsCreated: createdCount,
    recordsDeduplicated: dedupeCount,
    syncLogId: syncLog.id,
  };
}

export async function processWithingsWebhook(externalUserId: string) {
  const connections = await db.integrationConnection.findMany({
    where: { provider: "WITHINGS", externalUserId, revokedAt: null },
    select: { studentId: true },
  });
  let synced = 0;
  for (const c of connections) {
    try {
      await syncWithingsNow({ id: null, role: "SYSTEM" }, c.studentId);
      synced++;
    } catch {
      // ignora individual para não derrubar demais contas
    }
  }
  return { matchedConnections: connections.length, synced };
}

export async function revokeIntegration(
  studentId: string,
  provider: HealthIntegrationProvider,
) {
  const existing = await db.integrationConnection.findUnique({
    where: { studentId_provider: { studentId, provider } },
  });
  if (!existing) {
    return { ok: true };
  }
  const updated = await db.integrationConnection.update({
    where: { id: existing.id },
    data: {
      status: "DISCONNECTED",
      accessTokenEncrypted: null,
      refreshTokenEncrypted: null,
      tokenExpiresAt: null,
      revokedAt: new Date(),
    },
  });
  return serializeIntegration(updated);
}

// ─── Apple HealthKit & Android Health Connect ─────────────────────

export async function configureHealthPlatform(
  studentId: string,
  input: {
    provider: "APPLE_HEALTHKIT" | "ANDROID_HEALTH_CONNECT";
    selectedMetrics: string[];
    enabled: boolean;
  },
) {
  const status: DeviceIntegrationStatus = input.enabled
    ? "PERMISSION_PENDING"
    : "DISCONNECTED";
  const row = await db.integrationConnection.upsert({
    where: { studentId_provider: { studentId, provider: input.provider } },
    create: {
      studentId,
      provider: input.provider,
      status,
      selectedMetrics: input.selectedMetrics.filter((c) => BODY_METRICS_BY_CODE.has(c)),
      revokedAt: input.enabled ? null : new Date(),
    },
    update: {
      status,
      selectedMetrics: input.selectedMetrics.filter((c) => BODY_METRICS_BY_CODE.has(c)),
      revokedAt: input.enabled ? null : new Date(),
    },
  });
  return serializeIntegration(row);
}

export async function ingestHealthPlatformBatch(
  actor: SessionUser,
  studentId: string,
  input: {
    provider: "APPLE_HEALTHKIT" | "ANDROID_HEALTH_CONNECT";
    records: Array<{
      externalMeasurementId: string;
      measuredAt: string;
      weightKg: number;
      heightCm?: number | null;
      deviceManufacturer?: string | null;
      measurements?: BodyMeasurementInput[];
    }>;
  },
) {
  const sourceType: BodyDataSourceType =
    input.provider === "APPLE_HEALTHKIT" ? "APPLE_HEALTHKIT" : "ANDROID_HEALTH_CONNECT";

  const connection = await db.integrationConnection.upsert({
    where: { studentId_provider: { studentId, provider: input.provider } },
    create: { studentId, provider: input.provider, status: "CONNECTED" },
    update: { status: "CONNECTED", lastSyncedAt: new Date(), lastError: null, revokedAt: null },
  });

  let created = 0;
  let deduplicated = 0;

  for (const r of input.records) {
    const res = await createBodyAssessment(actor, studentId, {
      weightKg: r.weightKg,
      heightCm: r.heightCm ?? null,
      measuredAt: r.measuredAt,
      sourceType,
      measurementOrigin: "MEASURED",
      deviceManufacturer: r.deviceManufacturer ?? (sourceType === "APPLE_HEALTHKIT" ? "Apple HealthKit" : "Health Connect"),
      integrationConnectionId: connection.id,
      externalMeasurementId: `${input.provider}:${r.externalMeasurementId}`,
      measurements: r.measurements ?? [],
    });
    if (res.deduplicated) deduplicated++;
    else created++;
  }

  await db.integrationSyncLog.create({
    data: {
      studentId,
      connectionId: connection.id,
      provider: input.provider,
      direction: "PUSH",
      status: "OK",
      recordsReceived: input.records.length,
      recordsCreated: created,
      recordsDeduplicated: deduplicated,
      finishedAt: new Date(),
    },
  });

  return { received: input.records.length, created, deduplicated };
}

// ─── Permissões LGPD e Compartilhamento Profissional ─────────────

export { assertHealthDataPermission };

/** null = próprio aluno ou admin (acesso completo). */
async function assertBodyDataActor(
  actor: SessionUser,
  studentId: string,
): Promise<HealthDataAccess | null> {
  if (actor.studentId === studentId || actor.role === "ADMIN") return null;
  if (actor.role === "STUDENT") {
    throw new HttpError(403, "FORBIDDEN_STUDENT_RESOURCE", "Acesso negado.");
  }
  if (actor.role === "TRAINER" && actor.trainerId) {
    await assertTrainerOwnsStudent(actor.trainerId, studentId, actor.id);
    return assertHealthDataPermission(studentId, "TRAINER", actor.trainerId);
  }
  if (actor.role === "NUTRITIONIST" && actor.nutritionistId) {
    await assertNutritionistOwnsPatient(actor.nutritionistId, studentId, actor.id);
    return assertHealthDataPermission(studentId, "NUTRITIONIST", actor.nutritionistId);
  }
  throw new HttpError(403, "FORBIDDEN_ROLE", "Sem permissão para dados corporais.");
}

function limitAssessment(dto: BodyAssessmentDTO, access: HealthDataAccess | null) {
  return access && !access.composition ? { ...dto, measurements: [] } : dto;
}

type BodyOverview = Awaited<ReturnType<typeof getStudentBodyEvolutionOverview>>;

/** Visão do profissional: respeita as categorias e omite dados internos do aluno. */
function toProfessionalOverview(o: BodyOverview, access: HealthDataAccess): BodyOverview {
  return {
    ...o,
    summary: { ...o.summary, pendingConfirmCount: 0 },
    latestAssessment: o.latestAssessment && limitAssessment(o.latestAssessment, access),
    initialAssessment: o.initialAssessment && limitAssessment(o.initialAssessment, access),
    assessments: o.assessments.map((a) => limitAssessment(a, access)),
    history: access.composition ? o.history : o.history.map((h) => ({ ...h, metricsCount: 0 })),
    pendingConfirmations: [],
    devices: [],
    integrations: [],
    permissions: [],
  };
}

export async function getHealthDataPermissions(studentId: string) {
  const [trainerLinks, nutriLinks, saved] = await Promise.all([
    db.trainerStudent.findMany({
      where: { studentId, status: { not: "ARCHIVED" } },
      select: { trainerId: true, trainer: { select: { user: { select: { name: true } } } } },
    }),
    db.nutritionistPatient.findMany({
      where: { studentId, status: { not: "ARCHIVED" } },
      select: {
        nutritionistId: true,
        nutritionist: { select: { user: { select: { name: true } } } },
      },
    }),
    db.healthDataPermission.findMany({ where: { studentId } }),
  ]);

  const savedMap = new Map(saved.map((p) => [`${p.targetType}:${p.targetId}`, p]));

  const items: Array<{
    targetType: "TRAINER" | "NUTRITIONIST";
    targetId: string;
    name: string;
    granted: boolean;
    allowedCategories: string[];
    revokedAt: string | null;
  }> = [];

  for (const t of trainerLinks) {
    const perm = savedMap.get(`TRAINER:${t.trainerId}`);
    items.push({
      targetType: "TRAINER",
      targetId: t.trainerId,
      name: t.trainer.user.name,
      granted: Boolean(perm?.granted),
      allowedCategories: perm?.granted ? perm.allowedCategories : [],
      revokedAt: perm?.revokedAt ? perm.revokedAt.toISOString() : null,
    });
  }
  for (const n of nutriLinks) {
    const perm = savedMap.get(`NUTRITIONIST:${n.nutritionistId}`);
    items.push({
      targetType: "NUTRITIONIST",
      targetId: n.nutritionistId,
      name: n.nutritionist.user.name,
      granted: Boolean(perm?.granted),
      allowedCategories: perm?.granted ? perm.allowedCategories : [],
      revokedAt: perm?.revokedAt ? perm.revokedAt.toISOString() : null,
    });
  }

  return items;
}

export async function upsertHealthDataPermission(
  studentId: string,
  input: {
    targetType: "TRAINER" | "NUTRITIONIST";
    targetId: string;
    granted: boolean;
    allowedCategories?: HealthDataCategory[];
  },
) {
  if (input.granted) {
    const link =
      input.targetType === "TRAINER"
        ? await db.trainerStudent.findFirst({
            where: { studentId, trainerId: input.targetId, status: { not: "ARCHIVED" } },
          })
        : await db.nutritionistPatient.findFirst({
            where: { studentId, nutritionistId: input.targetId, status: { not: "ARCHIVED" } },
          });
    if (!link) {
      throw new HttpError(404, "PROFESSIONAL_NOT_LINKED", "Profissional sem vínculo com você.");
    }
  }
  const categories: HealthDataCategory[] = [
    ...new Set(input.allowedCategories ?? (["WEIGHT", "COMPOSITION"] as const)),
  ];
  if (categories.includes("COMPOSITION") && !categories.includes("WEIGHT")) {
    categories.push("WEIGHT");
  }

  const row = await db.healthDataPermission.upsert({
    where: {
      studentId_targetType_targetId: {
        studentId,
        targetType: input.targetType,
        targetId: input.targetId,
      },
    },
    create: {
      studentId,
      targetType: input.targetType,
      targetId: input.targetId,
      granted: input.granted,
      allowedCategories: categories,
      revokedAt: input.granted ? null : new Date(),
    },
    update: {
      granted: input.granted,
      allowedCategories: categories,
      revokedAt: input.granted ? null : new Date(),
    },
  });

  await db.bodyAssessmentAuditLog.create({
    data: {
      studentId,
      actorRole: "STUDENT",
      action: input.granted ? "PERMISSION_GRANTED" : "PERMISSION_REVOKED",
      metadataJson: {
        targetType: input.targetType,
        targetId: input.targetId,
        allowedCategories: input.granted ? categories : [],
      } as Prisma.InputJsonValue,
    },
  });

  return row;
}

export async function getBodyEvolutionForTrainer(
  actor: SessionUser,
  trainerId: string,
  studentId: string,
) {
  await assertTrainerOwnsStudent(trainerId, studentId, actor.id);
  const access = await assertHealthDataPermission(studentId, "TRAINER", trainerId);

  await db.bodyAssessmentAuditLog.create({
    data: {
      studentId,
      actorUserId: actor.id,
      actorRole: "TRAINER",
      action: "VIEWED_BY_TRAINER",
      metadataJson: { trainerId } as Prisma.InputJsonValue,
    },
  });

  return toProfessionalOverview(
    await getStudentBodyEvolutionOverview(studentId, { period: "all" }),
    access,
  );
}

export async function getBodyEvolutionForNutritionist(
  actor: SessionUser,
  nutritionistId: string,
  studentId: string,
) {
  await assertNutritionistOwnsPatient(nutritionistId, studentId, actor.id);
  const access = await assertHealthDataPermission(studentId, "NUTRITIONIST", nutritionistId);

  await db.bodyAssessmentAuditLog.create({
    data: {
      studentId,
      actorUserId: actor.id,
      actorRole: "NUTRITIONIST",
      action: "VIEWED_BY_NUTRITIONIST",
      metadataJson: { nutritionistId } as Prisma.InputJsonValue,
    },
  });

  return toProfessionalOverview(
    await getStudentBodyEvolutionOverview(studentId, { period: "all" }),
    access,
  );
}

export async function exportStudentBodyDataLgpd(studentId: string) {
  const [student, assessments, devices, integrations, schedule, permissions, auditLogs] =
    await Promise.all([
      getStudentMeta(studentId),
      db.bodyAssessment.findMany({
        where: { studentId },
        orderBy: { measuredAt: "desc" },
        include: { measurements: true },
      }),
      db.connectedDevice.findMany({ where: { studentId } }),
      db.integrationConnection.findMany({ where: { studentId } }),
      db.weighingSchedule.findUnique({ where: { studentId } }),
      db.healthDataPermission.findMany({ where: { studentId } }),
      db.bodyAssessmentAuditLog.findMany({
        where: { studentId },
        orderBy: { createdAt: "desc" },
        take: 200,
      }),
    ]);

  return {
    exportedAt: new Date().toISOString(),
    subject: { id: student.id, name: student.user.name, email: student.user.email },
    assessments: assessments.map(serializeAssessment),
    devices: devices.map(serializeDevice),
    integrations: integrations.map(serializeIntegration),
    schedule: schedule ? serializeSchedule(schedule) : null,
    permissions,
    auditLogs,
  };
}

// ─── Relatórios (JSON + PDF) ─────────────────────────────────────

export async function buildBodyEvolutionReport(
  actor: SessionUser,
  studentId: string,
  options?: {
    period?: EvolutionPeriodFilter;
    baselineId?: string | null;
    currentId?: string | null;
    professionalNotes?: string | null;
  },
) {
  const access = await assertBodyDataActor(actor, studentId);

  const fullOverview = await getStudentBodyEvolutionOverview(studentId, {
    period: options?.period ?? "all",
  });
  const overview = access ? toProfessionalOverview(fullOverview, access) : fullOverview;

  const confirmedAsc = [...overview.assessments].reverse();
  let comparison: BodyComparisonResult | null = null;
  if (options?.baselineId && options?.currentId) {
    const a = overview.assessments.find((x) => x.id === options.baselineId);
    const b = overview.assessments.find((x) => x.id === options.currentId);
    if (a && b) comparison = computeBodyComparison(a, b);
  } else if (confirmedAsc.length >= 2) {
    comparison = computeBodyComparison(
      confirmedAsc[0],
      confirmedAsc[confirmedAsc.length - 1],
    );
  }

  const periodLabels: Record<EvolutionPeriodFilter, string> = {
    "7d": "Últimos 7 dias",
    "30d": "Últimos 30 dias",
    "90d": "Últimos 90 dias",
    "6m": "Últimos 6 meses",
    "1y": "Último ano",
    all: "Todo o período",
    custom: "Período personalizado",
  };

  const payload = {
    studentName: overview.student.name,
    periodLabel: periodLabels[overview.period],
    issuedAtIso: new Date().toISOString(),
    initialWeightKg: overview.summary.initialWeightKg,
    currentWeightKg: overview.summary.currentWeightKg,
    weightDeltaKg: overview.summary.totalDeltaKg,
    latestSourceLabel: overview.summary.lastSourceLabel,
    professionalNotes: options?.professionalNotes ?? null,
    weightSeries: confirmedAsc.map((a) => ({
      date: a.localDate,
      weightKg: a.weightKg,
      source: a.sourceType,
    })),
    comparison,
  };

  return {
    json: payload,
    pdfBuffer: generateBodyEvolutionPdf(payload),
  };
}
