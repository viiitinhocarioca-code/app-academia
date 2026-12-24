/**
 * Feature flags do Minha Saúde (SaaS). Um recurso só fica ativo quando:
 *   1) a flag está ligada pelo admin (por padrão DESLIGADA nos que dependem de algo externo), e
 *   2) a infraestrutura exigida está configurada (credenciais, provedor, arquivos).
 * Assim nenhuma integração aparece "conectada" sem condições reais.
 */
import fs from "node:fs";
import path from "node:path";
import type { SessionUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { HttpError } from "@/modules/tenant/guard";

export const FEATURE_FLAGS = {
  PRO_PANEL: { label: "Painel profissional", defaultOn: true, requires: null },
  FEMALE_HEALTH: { label: "Saúde feminina", defaultOn: true, requires: null },
  NUTRITION_BLE_SCALE: { label: "Balança nutricional Bluetooth (Web Bluetooth)", defaultOn: true, requires: null },
  STRAVA: { label: "Strava", defaultOn: false, requires: "STRAVA_CLIENT_ID e STRAVA_CLIENT_SECRET" },
  HEALTHKIT_BRIDGE: { label: "Apple Saúde / Apple Watch (app nativo)", defaultOn: false, requires: "app iOS nativo publicado" },
  HEALTH_CONNECT_BRIDGE: { label: "Google Health Connect (app nativo)", defaultOn: false, requires: "app Android nativo publicado" },
  GARMIN: { label: "Garmin", defaultOn: false, requires: "aprovação no Garmin Connect Developer Program" },
  FITBIT: { label: "Fitbit", defaultOn: false, requires: "FITBIT_CLIENT_ID e FITBIT_CLIENT_SECRET" },
  POLAR: { label: "Polar", defaultOn: false, requires: "POLAR_CLIENT_ID e POLAR_CLIENT_SECRET" },
  AI_ASSISTANT: { label: "Assistente com IA", defaultOn: false, requires: "AI_PROVIDER e chave do provedor" },
  AI_OCR: { label: "OCR de exames e receitas (IA)", defaultOn: false, requires: "provedor de IA com leitura de imagem" },
  MODEL_3D: { label: "Modelos corporais 3D", defaultOn: false, requires: "public/models/mascote-masculino.glb e mascote-feminino.glb" },
} as const;
export type FeatureKey = keyof typeof FEATURE_FLAGS;

/** A infraestrutura existe de verdade? (independente da flag) */
export function infrastructureReady(key: FeatureKey): boolean {
  const env = process.env;
  switch (key) {
    case "STRAVA":
      return Boolean(env.STRAVA_CLIENT_ID && env.STRAVA_CLIENT_SECRET);
    case "POLAR":
      return Boolean(env.POLAR_CLIENT_ID && env.POLAR_CLIENT_SECRET);
    case "FITBIT":
      return Boolean(env.FITBIT_CLIENT_ID && env.FITBIT_CLIENT_SECRET);
    case "GARMIN":
      return Boolean(env.GARMIN_CONSUMER_KEY && env.GARMIN_CONSUMER_SECRET);
    case "AI_ASSISTANT":
    case "AI_OCR":
      return Boolean(env.AI_PROVIDER && (env.ANTHROPIC_API_KEY || env.OPENAI_API_KEY || env.GEMINI_API_KEY || env.AI_LOCAL_URL));
    case "MODEL_3D":
      return ["mascote-masculino.glb", "mascote-feminino.glb"].every((f) => fs.existsSync(path.resolve(process.cwd(), "public", "models", f)));
    case "HEALTHKIT_BRIDGE":
      return env.HEALTHKIT_BRIDGE_ENABLED === "true";
    case "HEALTH_CONNECT_BRIDGE":
      return env.HEALTH_CONNECT_BRIDGE_ENABLED === "true";
    default:
      return true;
  }
}

export async function isFeatureEnabled(key: FeatureKey, organizationId?: string | null): Promise<boolean> {
  const row = await db.platformFeatureFlag.findUnique({ where: { key } });
  const on = row ? row.enabled : FEATURE_FLAGS[key].defaultOn;
  if (!on) return false;
  if (row && row.scopeOrgIds.length > 0 && organizationId && !row.scopeOrgIds.includes(organizationId)) return false;
  return infrastructureReady(key);
}

export async function listFlags() {
  const rows = await db.platformFeatureFlag.findMany();
  return (Object.keys(FEATURE_FLAGS) as FeatureKey[]).map((key) => {
    const row = rows.find((r) => r.key === key);
    const enabled = row ? row.enabled : FEATURE_FLAGS[key].defaultOn;
    const ready = infrastructureReady(key);
    return {
      key,
      label: FEATURE_FLAGS[key].label,
      enabled,
      infrastructureReady: ready,
      effective: enabled && ready,
      requires: FEATURE_FLAGS[key].requires,
    };
  });
}

export async function setFlag(admin: SessionUser, key: FeatureKey, enabled: boolean) {
  if (admin.role !== "ADMIN") throw new HttpError(403, "FORBIDDEN_ROLE", "Somente administradores.");
  await db.platformFeatureFlag.upsert({
    where: { key },
    create: { key, enabled, description: FEATURE_FLAGS[key].label, updatedByUserId: admin.id },
    update: { enabled, updatedByUserId: admin.id },
  });
  await recordAuditLog({ actorUserId: admin.id, action: "FEATURE_FLAG_CHANGED", entityType: "PlatformFeatureFlag", entityId: key, metadata: { enabled } });
}

/** Visão técnica do admin: contagens e estados, sem nenhum dado clínico. */
export async function adminTechOverview() {
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [orgs, pros, pendingPros, links, integrations, syncErrors, aiUsage, dataRecords] = await Promise.all([
    db.organization.count({ where: { isActive: true } }),
    db.healthProfessionalProfile.count({ where: { status: "APPROVED" } }),
    db.healthProfessionalProfile.count({ where: { status: "PENDING" } }),
    db.healthCareLink.groupBy({ by: ["status"], _count: { _all: true } }),
    db.integrationConnection.groupBy({ by: ["provider", "status"], _count: { _all: true } }),
    db.integrationSyncLog.count({ where: { startedAt: { gte: since }, status: { notIn: ["SUCCESS", "OK"] } } }).catch(() => 0),
    db.healthAiUsage.groupBy({ by: ["feature", "status"], where: { createdAt: { gte: since } }, _count: { _all: true }, _sum: { inputTokens: true, outputTokens: true } }),
    db.healthDataRecord.groupBy({ by: ["provider", "validationStatus"], _count: { _all: true } }),
  ]);
  return {
    organizations: orgs,
    approvedProfessionals: pros,
    pendingProfessionals: pendingPros,
    careLinks: links.map((l) => ({ status: l.status, count: l._count._all })),
    integrations: integrations.map((i) => ({ provider: i.provider, status: i.status, count: i._count._all })),
    syncErrors30d: syncErrors,
    aiUsage30d: aiUsage.map((a) => ({ feature: a.feature, status: a.status, count: a._count._all, inputTokens: a._sum.inputTokens ?? 0, outputTokens: a._sum.outputTokens ?? 0 })),
    healthData: dataRecords.map((d) => ({ provider: d.provider, status: d.validationStatus, count: d._count._all })),
  };
}
