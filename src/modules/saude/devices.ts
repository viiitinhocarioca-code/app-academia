/**
 * Central de dispositivos e dados de saúde (Fase 5).
 * - Estado de cada provedor vem de conexão REAL (IntegrationConnection) + flag + infraestrutura.
 * - Ingestão normalizada em HealthDataRecord com deduplicação (provedor + id externo + hash)
 *   e detecção de conflito/duplicidade com registros do app. Nada é calculado ou inventado.
 * - Ponte nativa (HealthKit / Health Connect): token por dispositivo; só o hash é guardado.
 */
import crypto from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { formatLocalDate, normalizeTimezone } from "@/lib/timezone";
import { HttpError } from "@/modules/tenant/guard";
import { syncActivityFromRecord } from "@/modules/activities/from-health-record";
import { isFeatureEnabled, infrastructureReady, type FeatureKey } from "./flags";
import { notifyHealthEvent } from "./notifications";

export const PROVIDERS = {
  STRAVA: { label: "Strava", kind: "OAUTH", flag: "STRAVA", note: "Corridas, caminhadas e ciclismo pela API oficial (OAuth)." },
  APPLE_HEALTHKIT: { label: "Apple Saúde", kind: "NATIVE", flag: "HEALTHKIT_BRIDGE", note: "Exige o app iOS nativo; o navegador não acessa o HealthKit." },
  APPLE_WATCH: { label: "Apple Watch", kind: "NATIVE", flag: "HEALTHKIT_BRIDGE", note: "Dados chegam pelo Apple Saúde (app iOS nativo)." },
  ANDROID_HEALTH_CONNECT: { label: "Google Health Connect", kind: "NATIVE", flag: "HEALTH_CONNECT_BRIDGE", note: "Exige o app Android nativo." },
  SAMSUNG_HEALTH: { label: "Samsung Health / Galaxy Watch", kind: "NATIVE", flag: "HEALTH_CONNECT_BRIDGE", note: "Pelo Health Connect, quando o app Samsung compartilha os dados." },
  GARMIN: { label: "Garmin", kind: "PARTNER", flag: "GARMIN", note: "Requer aprovação no programa de desenvolvedores Garmin." },
  FITBIT: { label: "Fitbit", kind: "OAUTH", flag: "FITBIT", note: "Requer credenciais do aplicativo Fitbit." },
  POLAR: { label: "Polar", kind: "OAUTH", flag: "POLAR", note: "Treinos dos relógios Polar pelo Polar Flow (API oficial AccessLink)." },
  WITHINGS: { label: "Balança Withings", kind: "EXISTING", flag: null, note: "Conector já existente em Evolução corporal." },
  BLE_GENERIC: { label: "Balança Bluetooth (peso)", kind: "EXISTING", flag: null, note: "Leitura por Bluetooth em Evolução corporal (Chrome/Android)." },
  NUTRITION_SCALE: { label: "Balança de cozinha Bluetooth", kind: "WEB_BLUETOOTH", flag: "NUTRITION_BLE_SCALE", note: "Pesagem de alimentos na nutrição (Weight Scale padrão BLE)." },
} as const;
export type ProviderKey = keyof typeof PROVIDERS;

export type DeviceState =
  | "NOT_CONNECTED"
  | "CONNECTED"
  | "SYNCING"
  | "SYNCED"
  | "PERMISSION_REQUIRED"
  | "SYNC_ERROR"
  | "EXTERNAL_DEPENDENCY"
  | "UNAVAILABLE";

export const DEVICE_STATE_LABEL: Record<DeviceState, string> = {
  NOT_CONNECTED: "Não conectado",
  CONNECTED: "Conectado",
  SYNCING: "Sincronizando",
  SYNCED: "Sincronizado",
  PERMISSION_REQUIRED: "Permissão necessária",
  SYNC_ERROR: "Erro de sincronização",
  EXTERNAL_DEPENDENCY: "Dependência externa pendente",
  UNAVAILABLE: "Integração indisponível",
};

export async function getDeviceCenter(studentId: string) {
  const [conns, tokens, counts] = await Promise.all([
    db.integrationConnection.findMany({ where: { studentId } }),
    db.healthDeviceToken.findMany({ where: { studentId, revokedAt: null }, select: { provider: true, lastUsedAt: true } }),
    db.healthDataRecord.groupBy({ by: ["provider"], where: { studentId }, _count: { _all: true }, _max: { syncedAt: true } }),
  ]);
  const items = [];
  for (const [key, p] of Object.entries(PROVIDERS) as Array<[ProviderKey, (typeof PROVIDERS)[ProviderKey]]>) {
    const flagOk = p.flag ? await isFeatureEnabled(p.flag as FeatureKey) : true;
    const infra = p.flag ? infrastructureReady(p.flag as FeatureKey) : true;
    const conn = conns.find((c) => c.provider === key);
    const token = tokens.find((t) => t.provider === key);
    const count = counts.find((c) => c.provider === key);
    let state: DeviceState;
    if (p.kind === "EXISTING") state = conn?.status === "CONNECTED" ? "CONNECTED" : "NOT_CONNECTED";
    else if (!infra) state = "EXTERNAL_DEPENDENCY";
    else if (!flagOk) state = "UNAVAILABLE";
    else if (conn?.status === "SYNCING") state = "SYNCING";
    else if (conn?.status === "SYNC_ERROR") state = "SYNC_ERROR";
    else if (conn?.status === "PERMISSION_PENDING") state = "PERMISSION_REQUIRED";
    else if (conn?.status === "CONNECTED" || token) state = count ? "SYNCED" : "CONNECTED";
    else state = "NOT_CONNECTED";
    items.push({
      key,
      label: p.label,
      kind: p.kind,
      note: p.note,
      state,
      stateLabel: DEVICE_STATE_LABEL[state],
      lastSyncedAt: (conn?.lastSyncedAt ?? count?._max.syncedAt ?? token?.lastUsedAt)?.toISOString() ?? null,
      records: count?._count._all ?? 0,
      scopes: conn?.scopes ?? [],
      lastError: conn?.lastError ?? null,
    });
  }
  return { items };
}

export async function disconnectProvider(studentId: string, provider: ProviderKey) {
  if (provider === "WITHINGS" || provider === "BLE_GENERIC" || provider === "NUTRITION_SCALE") {
    throw new HttpError(400, "MANAGED_ELSEWHERE", "Esta conexão é gerenciada em outra tela.");
  }
  await db.$transaction([
    db.integrationConnection.updateMany({
      where: { studentId, provider: provider as Prisma.IntegrationConnectionWhereInput["provider"] & string },
      data: { status: "DISCONNECTED", accessTokenEncrypted: null, refreshTokenEncrypted: null, tokenExpiresAt: null, revokedAt: new Date() },
    }),
    db.healthDeviceToken.updateMany({ where: { studentId, provider, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
}

// ─── Central de dados normalizados ───────────────────────────────

export const DATA_TYPES = {
  ACTIVITY: "Atividade física",
  STEPS: "Passos",
  DISTANCE: "Distância",
  ACTIVE_ENERGY: "Calorias ativas",
  HEART_RATE: "Frequência cardíaca",
  RESTING_HEART_RATE: "Frequência cardíaca em repouso",
  HRV: "Variabilidade da frequência cardíaca",
  SLEEP: "Sono",
  WEIGHT: "Peso",
  BODY_FAT: "Gordura corporal (estimativa)",
  MUSCLE_MASS: "Massa muscular (estimativa)",
  BODY_WATER: "Água corporal (estimativa)",
  FOOD_WEIGHT: "Pesagem de alimento",
} as const;
export type DataType = keyof typeof DATA_TYPES;

/** Indicadores de bioimpedância são estimativas do aparelho, não exames. */
const ESTIMATE_TYPES = new Set<DataType>(["BODY_FAT", "MUSCLE_MASS", "BODY_WATER"]);

export const recordInput = z.object({
  externalId: z.string().min(1).max(200),
  dataType: z.enum(Object.keys(DATA_TYPES) as [DataType, ...DataType[]]),
  valueNumeric: z.number().finite().nullable(),
  valueText: z.string().max(500).nullable(),
  unit: z.string().max(20).nullable(),
  measuredAt: z.string().datetime(),
  endedAt: z.string().datetime().nullable(),
  origin: z.enum(["DEVICE", "APP", "MANUAL", "IMPORT"]).default("DEVICE"),
  metadata: z.record(z.string(), z.unknown()).nullable(),
});
export type RecordInput = z.infer<typeof recordInput>;

function hashOf(r: RecordInput): string {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify([r.dataType, r.valueNumeric, r.valueText, r.unit, r.measuredAt, r.endedAt]))
    .digest("hex");
}

/**
 * Ingere registros de um provedor. Mesma chave externa = atualização idempotente.
 * - Corrida já registrada no app no mesmo dia com distância ±5% → DUPLICATE (ligada ao registro do app).
 * - Mesmo tipo e horário (±2 min) com valor diferente de outro provedor → CONFLICT (usuário decide).
 * - Estimativas de bioimpedância → PENDING_CONFIRMATION.
 */
export async function ingestRecords(studentId: string, provider: string, records: RecordInput[], usagePermissions: string[] = []) {
  const s = await db.studentProfile.findUniqueOrThrow({ where: { id: studentId }, select: { timezone: true } });
  const tz = normalizeTimezone(s.timezone);
  const out = { created: 0, updated: 0, unchanged: 0, duplicates: 0, conflicts: 0, pending: 0 };
  for (const r of records.slice(0, 1000)) {
    const payloadHash = hashOf(r);
    const existing = await db.healthDataRecord.findUnique({
      where: { studentId_provider_externalId: { studentId, provider, externalId: r.externalId } },
    });
    if (existing && existing.payloadHash === payloadHash) {
      out.unchanged += 1;
      continue;
    }
    const measuredAt = new Date(r.measuredAt);
    let validationStatus = ESTIMATE_TYPES.has(r.dataType) ? "PENDING_CONFIRMATION" : "CONFIRMED";
    let linkedEntityType: string | null = null;
    let linkedEntityId: string | null = null;

    if (r.dataType === "ACTIVITY" && r.metadata && typeof r.metadata.distanceKm === "number") {
      const localDate = formatLocalDate(measuredAt, tz);
      const dist = r.metadata.distanceKm as number;
      const run = await db.runningSession.findFirst({
        where: { studentId, localDate, status: "COMPLETED", distanceKm: { gte: dist * 0.95, lte: dist * 1.05 } },
        select: { id: true },
      });
      if (run) {
        validationStatus = "DUPLICATE";
        linkedEntityType = "RunningSession";
        linkedEntityId = run.id;
      }
    } else if (r.valueNumeric !== null) {
      const near = await db.healthDataRecord.findFirst({
        where: {
          studentId,
          dataType: r.dataType,
          provider: { not: provider },
          measuredAt: { gte: new Date(measuredAt.getTime() - 120_000), lte: new Date(measuredAt.getTime() + 120_000) },
          validationStatus: { in: ["CONFIRMED", "PENDING_CONFIRMATION"] },
        },
      });
      if (near && near.valueNumeric !== null && Math.abs(Number(near.valueNumeric) - r.valueNumeric) > 1e-6) {
        validationStatus = "CONFLICT";
        linkedEntityType = "HealthDataRecord";
        linkedEntityId = near.id;
      }
    }
    const data = {
      dataType: r.dataType,
      valueNumeric: r.valueNumeric,
      valueText: r.valueText,
      unit: r.unit,
      measuredAt,
      endedAt: r.endedAt ? new Date(r.endedAt) : null,
      origin: r.origin,
      validationStatus,
      usagePermissions,
      metadataJson: (r.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      payloadHash,
      linkedEntityType,
      linkedEntityId,
      syncedAt: new Date(),
    };
    let saved;
    if (existing) {
      saved = await db.healthDataRecord.update({ where: { id: existing.id }, data });
      out.updated += 1;
    } else {
      saved = await db.healthDataRecord.create({ data: { studentId, provider, externalId: r.externalId, ...data } });
      out.created += 1;
    }
    // Atividades físicas também alimentam o módulo Atividades (Treinos → Atividades)
    if (saved.dataType === "ACTIVITY") {
      await syncActivityFromRecord(saved);
    }
    if (validationStatus === "DUPLICATE") out.duplicates += 1;
    if (validationStatus === "CONFLICT") out.conflicts += 1;
    if (validationStatus === "PENDING_CONFIRMATION") out.pending += 1;
  }
  return out;
}

export async function listDataRecords(studentId: string, opts: { dataType?: string; provider?: string; status?: string; take?: number } = {}) {
  const rows = await db.healthDataRecord.findMany({
    where: {
      studentId,
      ...(opts.dataType ? { dataType: opts.dataType } : {}),
      ...(opts.provider ? { provider: opts.provider } : {}),
      ...(opts.status ? { validationStatus: opts.status } : {}),
    },
    orderBy: { measuredAt: "desc" },
    take: Math.min(opts.take ?? 100, 500),
  });
  return rows.map((r) => ({
    id: r.id,
    provider: r.provider,
    externalId: r.externalId,
    dataType: r.dataType,
    label: DATA_TYPES[r.dataType as DataType] ?? r.dataType,
    valueNumeric: r.valueNumeric === null ? null : Number(r.valueNumeric),
    valueText: r.valueText,
    unit: r.unit,
    measuredAt: r.measuredAt.toISOString(),
    syncedAt: r.syncedAt.toISOString(),
    origin: r.origin,
    validationStatus: r.validationStatus,
    isEstimate: ESTIMATE_TYPES.has(r.dataType as DataType),
    usagePermissions: r.usagePermissions,
    metadata: r.metadataJson,
  }));
}

/** O usuário confirma ou rejeita um registro pendente/conflitante. */
export async function reviewDataRecord(studentId: string, id: string, decision: "CONFIRMED" | "REJECTED") {
  const r = await db.healthDataRecord.findFirst({ where: { id, studentId } });
  if (!r) throw new HttpError(404, "RECORD_NOT_FOUND", "Registro não encontrado.");
  await db.healthDataRecord.update({ where: { id }, data: { validationStatus: decision } });
}

// ─── Ponte nativa (apps iOS/Android) ─────────────────────────────

export async function createBridgeToken(studentId: string, provider: "APPLE_HEALTHKIT" | "ANDROID_HEALTH_CONNECT", label: string | null) {
  const flag: FeatureKey = provider === "APPLE_HEALTHKIT" ? "HEALTHKIT_BRIDGE" : "HEALTH_CONNECT_BRIDGE";
  if (!(await isFeatureEnabled(flag))) {
    throw new HttpError(503, "BRIDGE_UNAVAILABLE", "A integração nativa ainda não está disponível (depende do app nativo publicado).");
  }
  const plain = `hb_${crypto.randomBytes(32).toString("base64url")}`;
  await db.healthDeviceToken.create({
    data: { studentId, provider, tokenHash: crypto.createHash("sha256").update(plain).digest("hex"), label },
  });
  return plain; // exibido uma única vez
}

export async function authenticateBridge(bearer: string | null) {
  if (!bearer?.startsWith("hb_")) throw new HttpError(401, "BRIDGE_UNAUTHORIZED", "Token inválido.");
  const t = await db.healthDeviceToken.findUnique({ where: { tokenHash: crypto.createHash("sha256").update(bearer).digest("hex") } });
  if (!t || t.revokedAt) throw new HttpError(401, "BRIDGE_UNAUTHORIZED", "Token inválido ou revogado.");
  await db.healthDeviceToken.update({ where: { id: t.id }, data: { lastUsedAt: new Date() } });
  return t;
}

// ─── Strava (OAuth oficial) ──────────────────────────────────────

const STRAVA_AUTH = "https://www.strava.com/oauth/authorize";
const STRAVA_TOKEN = "https://www.strava.com/oauth/token";
const STRAVA_API = "https://www.strava.com/api/v3";
/** Limite contratual: dados do Strava só para o próprio usuário (sem IA, sem repasse). */
export const STRAVA_PERMISSIONS = ["OWNER_ONLY", "NO_AI", "NO_SHARING"];

function stateSecret() {
  return process.env.SESSION_SECRET || process.env.AUTH_SECRET || process.env.STRAVA_CLIENT_SECRET || "dev-only";
}

/** `state` assinado amarra o retorno do OAuth ao aluno (proteção contra CSRF). */
export function signOAuthState(studentId: string): string {
  const exp = Math.floor(Date.now() / 1000) + 600;
  const payload = `${studentId}.${exp}`;
  const sig = crypto.createHmac("sha256", stateSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyOAuthState(state: string): string {
  const [studentId, exp, sig] = state.split(".");
  if (!studentId || !exp || !sig) throw new HttpError(400, "OAUTH_STATE_INVALID", "Retorno inválido.");
  const expected = crypto.createHmac("sha256", stateSecret()).update(`${studentId}.${exp}`).digest("base64url");
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) || Number(exp) < Date.now() / 1000) {
    throw new HttpError(400, "OAUTH_STATE_INVALID", "Retorno inválido ou expirado.");
  }
  return studentId;
}

export async function stravaAuthorizeUrl(studentId: string, redirectUri: string) {
  if (!(await isFeatureEnabled("STRAVA"))) throw new HttpError(503, "STRAVA_UNAVAILABLE", "Integração com Strava indisponível no momento.");
  const q = new URLSearchParams({
    client_id: process.env.STRAVA_CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: "code",
    approval_prompt: "auto",
    scope: "read,activity:read_all",
    state: signOAuthState(studentId),
  });
  return `${STRAVA_AUTH}?${q.toString()}`;
}

interface StravaToken {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  athlete?: { id: number };
}

async function stravaPostToken(body: Record<string, string>): Promise<StravaToken> {
  const res = await fetch(STRAVA_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.STRAVA_CLIENT_ID!, client_secret: process.env.STRAVA_CLIENT_SECRET!, ...body }),
  });
  if (!res.ok) throw new HttpError(502, "STRAVA_TOKEN_FAILED", "O Strava recusou a autorização.");
  return (await res.json()) as StravaToken;
}

export async function stravaExchange(studentId: string, code: string, grantedScope: string | null) {
  const t = await stravaPostToken({ code, grant_type: "authorization_code" });
  const scopes = (grantedScope ?? "").split(",").filter(Boolean);
  const status = scopes.includes("activity:read_all") || scopes.includes("activity:read") ? "CONNECTED" : "PERMISSION_PENDING";
  await db.integrationConnection.upsert({
    where: { studentId_provider: { studentId, provider: "STRAVA" } },
    create: {
      studentId,
      provider: "STRAVA",
      status,
      externalUserId: t.athlete ? String(t.athlete.id) : null,
      accessTokenEncrypted: encryptSecret(t.access_token),
      refreshTokenEncrypted: encryptSecret(t.refresh_token),
      tokenExpiresAt: new Date(t.expires_at * 1000),
      scopes,
    },
    update: {
      status,
      externalUserId: t.athlete ? String(t.athlete.id) : undefined,
      accessTokenEncrypted: encryptSecret(t.access_token),
      refreshTokenEncrypted: encryptSecret(t.refresh_token),
      tokenExpiresAt: new Date(t.expires_at * 1000),
      scopes,
      revokedAt: null,
      lastError: null,
    },
  });
}

/** Renova o token quando falta menos de 5 min (rotação: o novo refresh substitui o antigo). */
async function stravaAccessToken(studentId: string): Promise<string> {
  const c = await db.integrationConnection.findUnique({ where: { studentId_provider: { studentId, provider: "STRAVA" } } });
  if (!c?.accessTokenEncrypted || !c.refreshTokenEncrypted || c.status === "DISCONNECTED") {
    throw new HttpError(409, "STRAVA_NOT_CONNECTED", "Strava não conectado.");
  }
  if (c.tokenExpiresAt && c.tokenExpiresAt.getTime() - Date.now() > 300_000) return decryptSecret(c.accessTokenEncrypted);
  const t = await stravaPostToken({ grant_type: "refresh_token", refresh_token: decryptSecret(c.refreshTokenEncrypted) });
  await db.integrationConnection.update({
    where: { id: c.id },
    data: { accessTokenEncrypted: encryptSecret(t.access_token), refreshTokenEncrypted: encryptSecret(t.refresh_token), tokenExpiresAt: new Date(t.expires_at * 1000) },
  });
  return t.access_token;
}

interface StravaActivity {
  id: number;
  sport_type?: string;
  type?: string;
  start_date: string;
  distance: number;
  moving_time: number;
  elapsed_time: number;
  average_speed?: number;
  total_elevation_gain?: number;
  average_heartrate?: number;
  max_heartrate?: number;
  average_cadence?: number;
  kilojoules?: number;
  calories?: number;
  map?: { summary_polyline?: string | null };
}

/** Converte uma atividade do Strava em registro normalizado (apenas campos fornecidos). */
export function mapStravaActivity(a: StravaActivity): RecordInput {
  const distanceKm = Number((a.distance / 1000).toFixed(3));
  return {
    externalId: `strava:${a.id}`,
    dataType: "ACTIVITY",
    valueNumeric: distanceKm,
    valueText: a.sport_type ?? a.type ?? null,
    unit: "km",
    measuredAt: new Date(a.start_date).toISOString(),
    endedAt: new Date(new Date(a.start_date).getTime() + a.elapsed_time * 1000).toISOString(),
    origin: "IMPORT",
    metadata: {
      sport: a.sport_type ?? a.type ?? null,
      distanceKm,
      movingSeconds: a.moving_time,
      elapsedSeconds: a.elapsed_time,
      avgSpeedMs: a.average_speed ?? null,
      paceSecPerKm: distanceKm > 0 ? Math.round(a.moving_time / distanceKm) : null,
      elevationGainM: a.total_elevation_gain ?? null,
      avgHeartRate: a.average_heartrate ?? null,
      maxHeartRate: a.max_heartrate ?? null,
      avgCadence: a.average_cadence ?? null,
      // Calorias só quando o Strava informa; nunca estimadas aqui.
      calories: a.calories ?? null,
      hasRoute: Boolean(a.map?.summary_polyline),
    },
  };
}

export async function stravaSync(studentId: string, days = 30) {
  const conn = await db.integrationConnection.findUnique({ where: { studentId_provider: { studentId, provider: "STRAVA" } } });
  if (!conn) throw new HttpError(409, "STRAVA_NOT_CONNECTED", "Strava não conectado.");
  await db.integrationConnection.update({ where: { id: conn.id }, data: { status: "SYNCING" } });
  const log = await db.integrationSyncLog.create({ data: { studentId, connectionId: conn.id, provider: "STRAVA", status: "RUNNING" } });
  try {
    const token = await stravaAccessToken(studentId);
    const after = Math.floor((conn.lastSyncedAt?.getTime() ?? Date.now() - days * 86_400_000) / 1000);
    const res = await fetch(`${STRAVA_API}/athlete/activities?after=${after}&per_page=100`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) throw new HttpError(409, "STRAVA_PERMISSION", "Permissão do Strava revogada ou insuficiente.");
    if (res.status === 429) throw new HttpError(429, "STRAVA_RATE_LIMIT", "Limite de requisições do Strava atingido. Tente mais tarde.");
    if (!res.ok) throw new HttpError(502, "STRAVA_ERROR", "O Strava não respondeu.");
    const activities = (await res.json()) as StravaActivity[];
    const r = await ingestRecords(studentId, "STRAVA", activities.map(mapStravaActivity), STRAVA_PERMISSIONS);
    await db.integrationConnection.update({ where: { id: conn.id }, data: { status: "CONNECTED", lastSyncedAt: new Date(), lastError: null } });
    await db.integrationSyncLog.update({
      where: { id: log.id },
      data: { status: "SUCCESS", finishedAt: new Date(), recordsReceived: activities.length, recordsCreated: r.created, recordsDeduplicated: r.duplicates + r.unchanged },
    });
    return r;
  } catch (error) {
    const message = error instanceof Error ? error.message : "erro";
    await db.integrationConnection.update({
      where: { id: conn.id },
      data: { status: error instanceof HttpError && error.code === "STRAVA_PERMISSION" ? "PERMISSION_PENDING" : "SYNC_ERROR", lastError: message.slice(0, 200) },
    });
    await db.integrationSyncLog.update({ where: { id: log.id }, data: { status: "ERROR", finishedAt: new Date(), errorMessage: message.slice(0, 500) } });
    await notifyHealthEvent(studentId, "DEVICES", { title: "Sincronização pendente", body: "Uma integração precisa de atenção. Veja em Dispositivos.", linkUrl: "/app/saude/dispositivos" });
    throw error;
  }
}

/** Webhook do Strava: valida assinatura de inscrição e só agenda nova sincronização (sem confiar no corpo). */
export async function stravaWebhookEvent(event: { owner_id?: number; object_type?: string; aspect_type?: string; subscription_id?: number; updates?: Record<string, string> }) {
  const expected = process.env.STRAVA_WEBHOOK_SUBSCRIPTION_ID;
  if (!expected || String(event.subscription_id) !== expected) throw new HttpError(403, "WEBHOOK_REJECTED", "Inscrição desconhecida.");
  if (!event.owner_id) return { handled: false };
  const conn = await db.integrationConnection.findFirst({ where: { provider: "STRAVA", externalUserId: String(event.owner_id), revokedAt: null } });
  if (!conn) return { handled: false };
  if (event.object_type === "athlete" && event.updates?.authorized === "false") {
    // Desautorização feita no Strava: revoga na hora.
    await db.integrationConnection.update({ where: { id: conn.id }, data: { status: "DISCONNECTED", accessTokenEncrypted: null, refreshTokenEncrypted: null, revokedAt: new Date() } });
    return { handled: true };
  }
  await stravaSync(conn.studentId).catch(() => {});
  return { handled: true };
}
