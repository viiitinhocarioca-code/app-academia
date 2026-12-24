import crypto from "node:crypto";
import { db } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { disconnectProvider, signOAuthState } from "@/modules/saude/devices";
import { isFeatureEnabled } from "@/modules/saude/flags";
import { HttpError } from "@/modules/tenant/guard";
import { mapExternalType } from "./contracts";
import { parseActivityFile, type ParsedActivity } from "./file-import";
import { saveActivity } from "./service";

/**
 * Polar AccessLink v3 (API oficial). Documentação: https://www.polar.com/accesslink-api/
 * - Token não expira e não tem refresh; guardado criptografado e apagado ao desconectar.
 * - O usuário precisa ser registrado (POST /v3/users) antes de qualquer leitura.
 * - Cada treino é importado pelo .FIT (voltas, rota, zonas) com o resumo JSON como reserva.
 */

const AUTH_URL = "https://flow.polar.com/oauth2/authorization";
const TOKEN_URL = "https://polarremote.com/v2/oauth2/token";
const API = "https://www.polaraccesslink.com/v3";
const SCOPE = "accesslink.read_all";

export type PolarExercise = {
  id: string;
  start_time?: string;
  start_time_utc_offset?: number;
  duration?: string;
  distance?: number;
  calories?: number;
  heart_rate?: { average?: number; maximum?: number };
  sport?: string;
  detailed_sport_info?: string;
};

function basicAuth(): string {
  const id = process.env.POLAR_CLIENT_ID;
  const secret = process.env.POLAR_CLIENT_SECRET;
  if (!id || !secret) throw new HttpError(503, "POLAR_UNAVAILABLE", "Integração com Polar indisponível no momento.");
  return `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`;
}

// ─── Conversões puras ────────────────────────────────────────────

/** "PT1H2M3.5S" → 3724 segundos. */
export function isoDurationToSeconds(iso: string | undefined | null): number | null {
  if (!iso) return null;
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?)?$/.exec(iso.trim());
  if (!m) return null;
  const [, d, h, min, s] = m;
  return Math.round(Number(d ?? 0) * 86400 + Number(h ?? 0) * 3600 + Number(min ?? 0) * 60 + Number(s ?? 0));
}

/** Hora local da Polar + deslocamento (minutos) → instante UTC. */
function localToUtc(local: string, offsetMinutes: number): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(local);
  if (!m) return new Date(local);
  const [, y, mo, d, h, mi, s] = m.map(Number) as unknown as number[];
  return new Date(Date.UTC(y, mo - 1, d, h, mi, s) - offsetMinutes * 60_000);
}

/** Resumo JSON da Polar → atividade (reserva quando o .FIT não está disponível). */
export function parsePolarSummary(e: PolarExercise): ParsedActivity {
  const startedAt = localToUtc(e.start_time ?? "", e.start_time_utc_offset ?? 0);
  if (Number.isNaN(startedAt.getTime())) {
    throw new HttpError(502, "POLAR_INVALID_EXERCISE", "Treino da Polar sem horário de início.");
  }
  const calories = typeof e.calories === "number" ? Math.round(e.calories) : null;
  // O esporte detalhado (ex.: ROAD_BIKING) é mais preciso; sem tradução, usa o esporte geral
  const detailed = mapExternalType("POLAR", e.detailed_sport_info ?? null);
  return {
    modality: detailed !== "OTHER" ? detailed : mapExternalType("POLAR", e.sport ?? null),
    externalId: `polar:${e.id}`,
    startedAt,
    durationSeconds: isoDurationToSeconds(e.duration),
    distanceM: typeof e.distance === "number" ? e.distance : null,
    calories,
    caloriesSource: calories != null ? "DEVICE" : null,
    avgHr: e.heart_rate?.average ?? null,
    maxHr: e.heart_rate?.maximum ?? null,
  };
}

// ─── HTTP ────────────────────────────────────────────────────────

async function polarGet(path: string, token: string, accept = "application/json"): Promise<Response> {
  return fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: accept } });
}

// ─── Conexão ─────────────────────────────────────────────────────

export async function polarAuthorizeUrl(studentId: string, redirectUri: string): Promise<string> {
  if (!(await isFeatureEnabled("POLAR"))) {
    throw new HttpError(503, "POLAR_UNAVAILABLE", "Integração com Polar indisponível no momento.");
  }
  const q = new URLSearchParams({
    response_type: "code",
    client_id: process.env.POLAR_CLIENT_ID!,
    redirect_uri: redirectUri,
    scope: SCOPE,
    state: signOAuthState(studentId),
  });
  return `${AUTH_URL}?${q.toString()}`;
}

/** Troca o código, registra o usuário na Polar (id interno opaco, nunca e-mail) e grava a conexão. */
export async function polarExchange(studentId: string, code: string, redirectUri: string): Promise<void> {
  const tokenRes = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: basicAuth(),
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json;charset=UTF-8",
    },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri }).toString(),
  });
  if (!tokenRes.ok) throw new HttpError(502, "POLAR_TOKEN_FAILED", "Não foi possível concluir a conexão com a Polar.");
  const token = (await tokenRes.json()) as { access_token?: string; x_user_id?: number | string };
  if (!token.access_token || token.x_user_id == null) {
    throw new HttpError(502, "POLAR_TOKEN_FAILED", "Resposta inválida da Polar.");
  }

  const reg = await fetch(`${API}/users`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token.access_token}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ "member-id": studentId }),
  });
  if (reg.status === 403) {
    throw new HttpError(
      409,
      "POLAR_CONSENT_REQUIRED",
      "Aceite os termos de compartilhamento em account.polar.com e tente de novo.",
    );
  }
  if (!reg.ok && reg.status !== 409) {
    throw new HttpError(502, "POLAR_REGISTER_FAILED", "Não foi possível registrar sua conta na Polar.");
  }

  const data = {
    status: "CONNECTED" as const,
    externalUserId: String(token.x_user_id),
    accessTokenEncrypted: encryptSecret(token.access_token),
    refreshTokenEncrypted: null,
    tokenExpiresAt: null,
    scopes: [SCOPE],
    revokedAt: null,
    lastError: null,
  };
  await db.integrationConnection.upsert({
    where: { studentId_provider: { studentId, provider: "POLAR" } },
    create: { studentId, provider: "POLAR", ...data },
    update: data,
  });
}

async function activeConnection(studentId: string) {
  const conn = await db.integrationConnection.findUnique({
    where: { studentId_provider: { studentId, provider: "POLAR" } },
  });
  if (!conn || !conn.accessTokenEncrypted || conn.status === "DISCONNECTED") return null;
  return { conn, token: decryptSecret(conn.accessTokenEncrypted) };
}

// ─── Importação ──────────────────────────────────────────────────

/** Importa um treino: .FIT quando houver (mais completo); senão o resumo JSON. */
export async function polarImportExercise(studentId: string, accessToken: string, exerciseId: string) {
  const id = encodeURIComponent(exerciseId);
  let parsed: ParsedActivity | null = null;
  const fit = await polarGet(`/exercises/${id}/fit`, accessToken, "*/*");
  if (fit.ok) {
    const bytes = new Uint8Array(await fit.arrayBuffer());
    try {
      parsed = { ...parseActivityFile(`${exerciseId}.fit`, bytes), externalId: `polar:${exerciseId}` };
    } catch {
      parsed = null;
    }
  }
  if (!parsed) {
    const res = await polarGet(`/exercises/${id}`, accessToken);
    if (!res.ok) throw new HttpError(502, "POLAR_EXERCISE_FAILED", `Polar respondeu ${res.status} ao buscar o treino.`);
    parsed = parsePolarSummary((await res.json()) as PolarExercise);
  }
  return saveActivity(studentId, { ...parsed, source: "POLAR" });
}

/** Lista os treinos dos últimos 30 dias (limite da Polar) e importa cada um. */
export async function polarSync(studentId: string): Promise<{ created: number; updated: number }> {
  const active = await activeConnection(studentId);
  if (!active) throw new HttpError(409, "POLAR_NOT_CONNECTED", "Polar não conectada.");
  const log = await db.integrationSyncLog.create({
    data: { studentId, connectionId: active.conn.id, provider: "POLAR", status: "RUNNING" },
  });
  try {
    const res = await polarGet("/exercises", active.token);
    if (res.status === 401 || res.status === 403) {
      throw new HttpError(409, "POLAR_PERMISSION", "Permissão da Polar revogada. Conecte de novo.");
    }
    if (!res.ok) throw new HttpError(502, "POLAR_UNAVAILABLE", `Polar indisponível (${res.status}). Tente mais tarde.`);
    const list = (await res.json()) as PolarExercise[];
    const out = { created: 0, updated: 0 };
    const items = Array.isArray(list) ? list.slice(0, 200) : [];
    // Pula o que já foi importado (o aviso automático já trouxe): poupa o limite de requisições da Polar
    const known = new Set(
      (
        await db.activitySession.findMany({
          where: { studentId, source: "POLAR", externalId: { in: items.map((e) => `polar:${e.id}`) } },
          select: { externalId: true },
        })
      ).map((a) => a.externalId),
    );
    for (const e of items) {
      if (known.has(`polar:${e.id}`)) continue;
      const r = await polarImportExercise(studentId, active.token, e.id);
      if (r.outcome === "UPDATED") out.updated += 1;
      else out.created += 1;
    }
    await db.integrationConnection.update({
      where: { id: active.conn.id },
      data: { status: "CONNECTED", lastSyncedAt: new Date(), lastError: null },
    });
    await db.integrationSyncLog.update({
      where: { id: log.id },
      data: { status: "SUCCESS", finishedAt: new Date(), recordsReceived: list.length, recordsCreated: out.created },
    });
    return out;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Falha ao sincronizar com a Polar.";
    await db.integrationConnection.update({
      where: { id: active.conn.id },
      data: { status: err instanceof HttpError && err.code === "POLAR_PERMISSION" ? "PERMISSION_PENDING" : "SYNC_ERROR", lastError: message.slice(0, 200) },
    });
    await db.integrationSyncLog.update({
      where: { id: log.id },
      data: { status: "ERROR", finishedAt: new Date(), errorMessage: message.slice(0, 500) },
    });
    throw err;
  }
}

// ─── Aviso automático (webhook) ──────────────────────────────────

/** HMAC-SHA256 (hex) do corpo bruto com POLAR_WEBHOOK_SECRET, comparado em tempo constante. */
export function verifyPolarSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.POLAR_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const given = signature.trim().toLowerCase();
  if (given.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

export async function handlePolarWebhook(
  rawBody: string,
  headers: { event: string | null; signature: string | null },
): Promise<{ status: number; imported?: boolean }> {
  // A Polar confirma o endereço com PING na criação do webhook: sempre 200
  if (headers.event === "PING") return { status: 200 };
  if (!verifyPolarSignature(rawBody, headers.signature)) return { status: 401 };

  let payload: { event?: string; user_id?: number | string; entity_id?: string };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return { status: 400 };
  }
  if (payload.event !== "EXERCISE" || payload.user_id == null || !payload.entity_id) return { status: 200, imported: false };

  const conn = await db.integrationConnection.findFirst({
    where: { provider: "POLAR", externalUserId: String(payload.user_id), status: { not: "DISCONNECTED" } },
  });
  // Usuário desconhecido ou desconectado: 200 para a Polar não desativar o webhook, sem importar nada
  if (!conn || !conn.accessTokenEncrypted) return { status: 200, imported: false };
  try {
    await polarImportExercise(conn.studentId, decryptSecret(conn.accessTokenEncrypted), payload.entity_id);
    return { status: 200, imported: true };
  } catch {
    // Falha temporária: o treino continua disponível pelo botão "Buscar do relógio"
    return { status: 200, imported: false };
  }
}

/** Revoga o acesso na Polar (DELETE /v3/users/{id}) e apaga o token local. */
export async function polarDisconnect(studentId: string): Promise<void> {
  const conn = await db.integrationConnection.findUnique({
    where: { studentId_provider: { studentId, provider: "POLAR" } },
  });
  if (conn?.accessTokenEncrypted && conn.externalUserId) {
    try {
      await fetch(`${API}/users/${encodeURIComponent(conn.externalUserId)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${decryptSecret(conn.accessTokenEncrypted)}` },
      });
    } catch {
      // Sem rede: o token local é apagado de qualquer forma
    }
  }
  await disconnectProvider(studentId, "POLAR");
}
