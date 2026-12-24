import type { HealthDataRecord } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { mapExternalType, type ActivitySource } from "./contracts";
import { saveActivity } from "./service";

/**
 * Ponte: registros brutos de atividade (HealthDataRecord, dataType ACTIVITY) viram ActivitySession.
 * Formato de metadata comum ao Strava (mapStravaActivity) e à ponte nativa:
 * { sport, distanceKm, movingSeconds, elapsedSeconds, avgHeartRate, maxHeartRate, avgCadence,
 *   avgSpeedMs, elevationGainM, calories }.
 */

const PROVIDER_TO_SOURCE: Record<string, ActivitySource> = {
  STRAVA: "STRAVA",
  APPLE_HEALTHKIT: "APPLE_HEALTH",
  ANDROID_HEALTH_CONNECT: "HEALTH_CONNECT",
  GARMIN: "GARMIN",
  POLAR: "POLAR",
};

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export async function syncActivityFromRecord(record: HealthDataRecord): Promise<void> {
  if (record.dataType !== "ACTIVITY" || record.validationStatus === "REJECTED") return;
  const source = PROVIDER_TO_SOURCE[record.provider];
  if (!source) return;

  const m = (record.metadataJson ?? {}) as Record<string, unknown>;
  const sport = typeof m.sport === "string" ? m.sport : record.valueText;
  const distanceKm = num(m.distanceKm) ?? (record.unit === "km" ? num(Number(record.valueNumeric)) : null);
  const elapsed =
    num(m.elapsedSeconds) ??
    (record.endedAt ? Math.round((record.endedAt.getTime() - record.measuredAt.getTime()) / 1000) : null);
  const calories = num(m.calories);
  const avgSpeedMs = num(m.avgSpeedMs);
  // Restrição do provedor (ex.: Strava "NO_SHARING"/"OWNER_ONLY") vale também para a atividade
  const ownerOnly = record.usagePermissions.includes("OWNER_ONLY") || record.usagePermissions.includes("NO_SHARING");

  const { activity } = await saveActivity(record.studentId, {
    modality: mapExternalType(source, sport),
    source,
    externalId: record.externalId,
    startedAt: record.measuredAt,
    endedAt: record.endedAt,
    durationSeconds: elapsed,
    movingSeconds: num(m.movingSeconds),
    distanceM: distanceKm != null ? Math.round(distanceKm * 1000) : null,
    calories: calories != null ? Math.round(calories) : null,
    caloriesSource: calories != null ? "DEVICE" : null,
    avgHr: num(m.avgHeartRate) != null ? Math.round(num(m.avgHeartRate)!) : null,
    maxHr: num(m.maxHeartRate) != null ? Math.round(num(m.maxHeartRate)!) : null,
    avgCadence: num(m.avgCadence) != null ? Math.round(num(m.avgCadence)!) : null,
    avgSpeedKmh: avgSpeedMs != null ? Number((avgSpeedMs * 3.6).toFixed(2)) : null,
    avgPaceSecPerKm: num(m.paceSecPerKm),
    elevationGainM: num(m.elevationGainM),
    ownerOnly,
    healthDataRecordId: record.id,
  });

  // A regra antiga do registro bruto já casou com uma corrida do app: a atividade segue o vínculo
  if (
    record.validationStatus === "DUPLICATE" &&
    record.linkedEntityType === "RunningSession" &&
    record.linkedEntityId &&
    activity.status === "ACTIVE"
  ) {
    await db.activitySession.update({
      where: { id: activity.id },
      data: { status: "LINKED", linkedRunningSessionId: record.linkedEntityId },
    });
  }
}
