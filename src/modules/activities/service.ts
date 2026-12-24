import crypto from "node:crypto";
import { Prisma, type ActivitySession } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { formatLocalDate, getWeekDateRange, normalizeTimezone } from "@/lib/timezone";
import { HttpError } from "@/modules/tenant/guard";
import {
  activityPatchInput,
  manualActivityInput,
  type ActivityModality,
  type ActivitySource,
} from "./contracts";
import { isSameActivity, mergeMissingFields, pickPrimary } from "./rules";

/** Atividade já normalizada, vinda do registro manual, de arquivo ou de relógio/app. */
export type NormalizedActivity = {
  modality: ActivityModality | string;
  source: ActivitySource;
  externalId: string;
  startedAt: Date;
  endedAt?: Date | null;
  title?: string | null;
  durationSeconds?: number | null;
  movingSeconds?: number | null;
  distanceM?: number | null;
  calories?: number | null;
  caloriesSource?: "DEVICE" | "MANUAL" | null;
  avgHr?: number | null;
  maxHr?: number | null;
  elevationGainM?: number | null;
  avgSpeedKmh?: number | null;
  avgPaceSecPerKm?: number | null;
  avgCadence?: number | null;
  avgPowerW?: number | null;
  lapsJson?: unknown;
  hrZonesJson?: unknown;
  routeJson?: unknown;
  extraJson?: unknown;
  rpe?: number | null;
  notes?: string | null;
  ownerOnly?: boolean;
  healthDataRecordId?: string | null;
};

export type SaveOutcome = "CREATED" | "UPDATED" | "DUPLICATE" | "LINKED";

const JSON_FIELDS = ["lapsJson", "hrZonesJson", "routeJson", "extraJson"] as const;

function toJson(value: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull {
  return value === null || value === undefined ? Prisma.DbNull : (value as Prisma.InputJsonValue);
}

/** Converte a atividade normalizada para os dados do Prisma (JSON nulo vira DbNull). */
function toData(input: NormalizedActivity, localDate: string) {
  const { lapsJson, hrZonesJson, routeJson, extraJson, ...rest } = input;
  const endedAt =
    input.endedAt ??
    (input.durationSeconds ? new Date(input.startedAt.getTime() + input.durationSeconds * 1000) : null);
  return {
    ...rest,
    endedAt,
    localDate,
    lapsJson: toJson(lapsJson),
    hrZonesJson: toJson(hrZonesJson),
    routeJson: toJson(routeJson),
    extraJson: toJson(extraJson),
  };
}

function toPatchData(patch: Record<string, unknown>) {
  const out: Record<string, unknown> = { ...patch };
  for (const f of JSON_FIELDS) if (f in out) out[f] = toJson(out[f]);
  return out;
}

async function studentTimezone(studentId: string): Promise<string> {
  const s = await db.studentProfile.findUniqueOrThrow({ where: { id: studentId }, select: { timezone: true } });
  return normalizeTimezone(s.timezone);
}

/** Sessão de musculação/corrida do app cujo horário cruza o da atividade do relógio. */
async function findOverlappingSession(studentId: string, input: NormalizedActivity) {
  if (input.modality !== "STRENGTH" && input.modality !== "RUN") return null;
  const start = input.startedAt;
  const end = new Date(start.getTime() + (input.durationSeconds ?? 0) * 1000);
  const windowStart = new Date(start.getTime() - 12 * 3600 * 1000);
  const overlaps = (s: { startedAt: Date; finishedAt: Date | null; durationSeconds?: number | null }) => {
    const sEnd = s.finishedAt ?? new Date(s.startedAt.getTime() + (s.durationSeconds ?? 3600) * 1000);
    return s.startedAt <= end && sEnd >= start;
  };
  if (input.modality === "STRENGTH") {
    const rows = await db.workoutSession.findMany({
      where: { studentId, startedAt: { gte: windowStart, lte: end }, status: { not: "ABANDONED" } },
      select: { id: true, startedAt: true, finishedAt: true, durationSeconds: true },
    });
    const hit = rows.find(overlaps);
    return hit ? { linkedWorkoutSessionId: hit.id } : null;
  }
  const rows = await db.runningSession.findMany({
    where: { studentId, startedAt: { gte: windowStart, lte: end } },
    select: { id: true, startedAt: true, finishedAt: true, durationSeconds: true },
  });
  const hit = rows.find(overlaps);
  return hit ? { linkedRunningSessionId: hit.id } : null;
}

/**
 * Ponto único de entrada de atividades (manual, arquivo, relógio/app).
 * Ordem: mesma fonte+id externo → atualiza; cruza musculação/corrida do app → LINKED;
 * mesma atividade de outra fonte → a de menor prioridade vira DUPLICATE; senão cria.
 */
export async function saveActivity(
  studentId: string,
  input: NormalizedActivity,
  opts: { restoreDeleted?: boolean } = {},
): Promise<{ activity: ActivitySession; outcome: SaveOutcome }> {
  const tz = await studentTimezone(studentId);
  const localDate = formatLocalDate(input.startedAt, tz);
  const data = toData(input, localDate);

  const existing = await db.activitySession.findUnique({
    where: { studentId_source_externalId: { studentId, source: input.source, externalId: input.externalId } },
  });
  if (existing) {
    // Atualiza só os dados medidos; preserva escolhas do aluno (modalidade corrigida, título, notas, esforço)
    const { notes: _notes, rpe: _rpe, modality: _modality, title: _title, ...measured } = data;
    void _notes;
    void _rpe;
    void _modality;
    void _title;
    // Reenvio explícito pelo aluno (ex.: importar o arquivo de novo) traz de volta o que ele excluiu;
    // sincronização automática não ressuscita atividade excluída.
    const restore = opts.restoreDeleted && existing.status === "DELETED" ? { status: "ACTIVE" } : {};
    const activity = await db.activitySession.update({ where: { id: existing.id }, data: { ...measured, ...restore } });
    return { activity, outcome: "UPDATED" };
  }

  const link = await findOverlappingSession(studentId, input);
  if (link) {
    const activity = await db.activitySession.create({ data: { ...data, studentId, status: "LINKED", ...link } });
    return { activity, outcome: "LINKED" };
  }

  const dayMs = 24 * 3600 * 1000;
  const candidates = await db.activitySession.findMany({
    where: {
      studentId,
      status: "ACTIVE",
      startedAt: { gte: new Date(input.startedAt.getTime() - dayMs), lte: new Date(input.startedAt.getTime() + dayMs) },
    },
    orderBy: { createdAt: "asc" },
  });
  const match = candidates.find((c) => isSameActivity(input, c));
  if (!match) {
    const activity = await db.activitySession.create({ data: { ...data, studentId, status: "ACTIVE" } });
    return { activity, outcome: "CREATED" };
  }

  if (pickPrimary(input, match) === "existing") {
    const activity = await db.$transaction(async (tx) => {
      const created = await tx.activitySession.create({
        data: { ...data, studentId, status: "DUPLICATE", duplicateOfId: match.id },
      });
      const patch = mergeMissingFields(match as unknown as Record<string, unknown>, input as unknown as Record<string, unknown>);
      if (Object.keys(patch).length) {
        await tx.activitySession.update({ where: { id: match.id }, data: toPatchData(patch) });
      }
      return created;
    });
    return { activity, outcome: "DUPLICATE" };
  }

  const activity = await db.$transaction(async (tx) => {
    const patch = mergeMissingFields(input as unknown as Record<string, unknown>, match as unknown as Record<string, unknown>);
    const created = await tx.activitySession.create({
      data: { ...data, ...toPatchData(patch), studentId, status: "ACTIVE" },
    });
    await tx.activitySession.update({ where: { id: match.id }, data: { status: "DUPLICATE", duplicateOfId: created.id } });
    return created;
  });
  return { activity, outcome: "CREATED" };
}

export async function createManualActivity(studentId: string, raw: unknown) {
  const v = manualActivityInput.parse(raw);
  return saveActivity(studentId, {
    modality: v.modality,
    source: "MANUAL",
    externalId: `manual:${crypto.randomUUID()}`,
    startedAt: new Date(v.startedAt),
    durationSeconds: v.durationSeconds,
    distanceM: v.distanceKm != null ? Math.round(v.distanceKm * 1000) : null,
    calories: v.calories ?? null,
    caloriesSource: v.calories != null ? "MANUAL" : null,
    avgHr: v.avgHr ?? null,
    maxHr: v.maxHr ?? null,
    rpe: v.rpe ?? null,
    notes: v.notes || null,
  });
}

export type WeekSummary = { count: number; durationSeconds: number; distanceM: number; calories: number };

export async function listActivities(
  studentId: string,
  opts: { from?: string; to?: string; cursor?: string; limit?: number },
) {
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50);
  const localDate =
    opts.from || opts.to ? { ...(opts.from ? { gte: opts.from } : {}), ...(opts.to ? { lte: opts.to } : {}) } : undefined;
  const rows = await db.activitySession.findMany({
    where: { studentId, status: "ACTIVE", ...(localDate ? { localDate } : {}) },
    orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
  });
  const items = rows.slice(0, limit);
  const nextCursor = rows.length > limit ? items[items.length - 1].id : null;

  const tz = await studentTimezone(studentId);
  const week = getWeekDateRange(formatLocalDate(new Date(), tz));
  const agg = await db.activitySession.aggregate({
    where: { studentId, status: "ACTIVE", localDate: { gte: week.startDate, lte: week.endDate } },
    _count: { _all: true },
    _sum: { durationSeconds: true, distanceM: true, calories: true },
  });
  const weekSummary: WeekSummary = {
    count: agg._count._all,
    durationSeconds: agg._sum.durationSeconds ?? 0,
    distanceM: agg._sum.distanceM ?? 0,
    calories: agg._sum.calories ?? 0,
  };
  return { items, nextCursor, weekSummary };
}

export async function getActivity(studentId: string, id: string): Promise<ActivitySession> {
  const a = await db.activitySession.findFirst({ where: { id, studentId, status: { not: "DELETED" } } });
  if (!a) throw new HttpError(404, "ACTIVITY_NOT_FOUND", "Atividade não encontrada.");
  return a;
}

export async function updateActivity(studentId: string, id: string, raw: unknown) {
  await getActivity(studentId, id);
  const patch = activityPatchInput.parse(raw);
  return db.activitySession.update({ where: { id }, data: patch });
}

export async function deleteActivity(studentId: string, id: string) {
  await getActivity(studentId, id);
  await db.activitySession.update({ where: { id }, data: { status: "DELETED" } });
  return { ok: true };
}

/** Desfaz vínculo com musculação/corrida ou deduplicação errada. */
export async function unlinkActivity(studentId: string, id: string) {
  const a = await getActivity(studentId, id);
  if (a.status !== "LINKED" && a.status !== "DUPLICATE") return a;
  return db.activitySession.update({
    where: { id },
    data: { status: "ACTIVE", linkedWorkoutSessionId: null, linkedRunningSessionId: null, duplicateOfId: null },
  });
}

/** Dados do relógio que se juntaram a uma musculação ou corrida do app. */
export async function getLinkedWatchData(
  studentId: string,
  ref: { workoutSessionId?: string; runningSessionId?: string },
): Promise<ActivitySession | null> {
  if (!ref.workoutSessionId && !ref.runningSessionId) return null;
  return db.activitySession.findFirst({
    where: {
      studentId,
      status: "LINKED",
      ...(ref.workoutSessionId ? { linkedWorkoutSessionId: ref.workoutSessionId } : {}),
      ...(ref.runningSessionId ? { linkedRunningSessionId: ref.runningSessionId } : {}),
    },
    orderBy: { startedAt: "desc" },
  });
}

export type DeviceFetchState = "SYNCED" | "AUTOMATIC" | "NOT_CONNECTED" | "ERROR";

/**
 * Botão "Buscar do relógio": sincroniza agora o que tem API de leitura (Strava) e informa o estado real
 * das demais fontes. Nunca afirma conexão que não existe.
 */
export async function fetchFromDevices(studentId: string): Promise<{
  sources: Array<{ provider: ActivitySource; state: DeviceFetchState; imported: number; message?: string }>;
}> {
  const [connections, bridgeTokens] = await Promise.all([
    db.integrationConnection.findMany({
      where: { studentId, provider: { in: ["STRAVA", "GARMIN", "POLAR"] }, revokedAt: null },
      select: { provider: true, status: true },
    }),
    db.healthDeviceToken.findMany({ where: { studentId, revokedAt: null }, select: { provider: true } }),
  ]);
  const connected = new Set(connections.filter((c) => c.status !== "DISCONNECTED").map((c) => String(c.provider)));
  const bridges = new Set(bridgeTokens.map((t) => t.provider));

  const sources: Array<{ provider: ActivitySource; state: DeviceFetchState; imported: number; message?: string }> = [];

  if (connected.has("STRAVA")) {
    try {
      // Import dinâmico: saude/devices também importa este módulo (ponte de atividades)
      const { stravaSync } = await import("@/modules/saude/devices");
      const r = await stravaSync(studentId);
      sources.push({ provider: "STRAVA", state: "SYNCED", imported: r.created });
    } catch (err) {
      sources.push({
        provider: "STRAVA",
        state: "ERROR",
        imported: 0,
        message: err instanceof Error ? err.message : "Falha ao sincronizar.",
      });
    }
  } else {
    sources.push({ provider: "STRAVA", state: "NOT_CONNECTED", imported: 0 });
  }

  // Polar: além do aviso automático, busca agora os treinos dos últimos 30 dias
  if (connected.has("POLAR")) {
    try {
      const { polarSync } = await import("./polar");
      const r = await polarSync(studentId);
      sources.push({ provider: "POLAR", state: "SYNCED", imported: r.created });
    } catch (err) {
      sources.push({
        provider: "POLAR",
        state: "ERROR",
        imported: 0,
        message: err instanceof Error ? err.message : "Falha ao sincronizar.",
      });
    }
  } else {
    sources.push({ provider: "POLAR", state: "NOT_CONNECTED", imported: 0 });
  }
  // Garmin envia avisos automáticos quando conectado (depende da aprovação da Garmin)
  sources.push({ provider: "GARMIN", state: connected.has("GARMIN") ? "AUTOMATIC" : "NOT_CONNECTED", imported: 0 });
  sources.push({
    provider: "APPLE_HEALTH",
    state: bridges.has("APPLE_HEALTHKIT") ? "AUTOMATIC" : "NOT_CONNECTED",
    imported: 0,
  });
  sources.push({
    provider: "HEALTH_CONNECT",
    state: bridges.has("ANDROID_HEALTH_CONNECT") ? "AUTOMATIC" : "NOT_CONNECTED",
    imported: 0,
  });
  return { sources };
}

/** Exportação LGPD: todas as atividades do aluno, inclusive ocultas, duplicadas e excluídas. */
export async function buildActivitiesExport(studentId: string) {
  return db.activitySession.findMany({ where: { studentId }, orderBy: { startedAt: "desc" } });
}
