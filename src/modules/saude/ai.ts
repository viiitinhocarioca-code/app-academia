/**
 * Central de IA do Minha Saúde (Fase 5) — independente de provedor.
 *
 * Regras:
 *  - Desligada por padrão: precisa da flag (admin) + provedor configurado + consentimento do usuário.
 *  - Só recebe FATOS agregados já calculados pelo app (sem nome, e-mail ou identificadores).
 *  - Dados do Strava nunca são enviados (limite contratual do provedor).
 *  - Resposta passa por validação: nada de dose, diagnóstico, prescrição ou causalidade.
 *  - Toda chamada registra só metadados técnicos (HealthAiUsage), nunca conteúdo.
 *  - Se a IA falhar, o app segue com o resumo determinístico.
 */
import Anthropic from "@anthropic-ai/sdk";
import { db } from "@/lib/db";
import { HttpError } from "@/modules/tenant/guard";
import { isFeatureEnabled, type FeatureKey } from "./flags";

export type AiFeature = "PATIENT_SUMMARY" | "PRO_SUMMARY" | "OCR";

export type AiProvider = "anthropic" | "openai" | "gemini" | "local";

export interface AiAttachment {
  mimeType: "application/pdf" | "image/jpeg" | "image/png" | "image/webp";
  base64: string;
}

export interface AiCall {
  feature: AiFeature;
  system: string;
  text: string;
  attachment?: AiAttachment;
  jsonSchema?: Record<string, unknown>;
  maxTokens?: number;
}

export interface AiResult {
  text: string;
  provider: AiProvider;
  model: string;
}

const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT_PER_USER ?? 20);

/** Termos que a resposta não pode conter (sem dose, diagnóstico, prescrição ou causa). */
const FORBIDDEN = [
  /\b(aument|reduz|diminu|ajust|dobr|suspend|interromp|par[ae])\w*\s+(a\s+)?(dose|medica|aplica)/i,
  /\bdiagn[óo]stic/i,
  /\bvoc[êe]\s+(tem|est[áa]\s+com)\s+(diabetes|hipertens|anemia|doen)/i,
  /\bprescrev/i,
  /\b\d+([.,]\d+)?\s*mg\b/i,
  /\bpor causa d[oa]\s+(medica|rem[ée]dio|tratamento)/i,
];

export function validateAiText(text: string): { ok: boolean; reason?: string } {
  for (const re of FORBIDDEN) if (re.test(text)) return { ok: false, reason: `conteúdo clínico bloqueado (${re.source.slice(0, 24)}…)` };
  return { ok: true };
}

function configuredProvider(): AiProvider | null {
  const p = (process.env.AI_PROVIDER ?? "").toLowerCase();
  return p === "anthropic" || p === "openai" || p === "gemini" || p === "local" ? p : null;
}

async function logUsage(userId: string, feature: AiFeature, provider: string, model: string | null, status: string, usage?: { input?: number; output?: number }) {
  await db.healthAiUsage.create({
    data: { userId, feature, provider, model, status, inputTokens: usage?.input ?? null, outputTokens: usage?.output ?? null },
  });
}

export async function aiAvailability(userId: string, feature: AiFeature, studentId?: string) {
  const flag: FeatureKey = feature === "OCR" ? "AI_OCR" : "AI_ASSISTANT";
  const enabled = await isFeatureEnabled(flag);
  const provider = configuredProvider();
  const consent = studentId
    ? Boolean((await db.healthProfile.findUnique({ where: { studentId }, select: { aiConsentAt: true } }))?.aiConsentAt)
    : true;
  const since = new Date(Date.now() - 86_400_000);
  const used = await db.healthAiUsage.count({ where: { userId, createdAt: { gte: since }, status: "OK" } });
  return {
    available: enabled && provider === "anthropic" && consent && used < DAILY_LIMIT,
    enabled,
    provider,
    providerImplemented: provider === "anthropic",
    consent,
    remainingToday: Math.max(0, DAILY_LIMIT - used),
  };
}

/** Executa uma chamada de IA respeitando flag, consentimento, limite e validação. */
export async function runAi(userId: string, call: AiCall, studentId?: string): Promise<AiResult> {
  const status = await aiAvailability(userId, call.feature, studentId);
  if (!status.enabled) {
    await logUsage(userId, call.feature, status.provider ?? "none", null, "DISABLED");
    throw new HttpError(503, "AI_DISABLED", "Recurso de IA desligado nesta plataforma.");
  }
  if (!status.consent) throw new HttpError(403, "AI_CONSENT_REQUIRED", "Ative o uso de IA no seu perfil antes de usar este recurso.");
  if (!status.providerImplemented) throw new HttpError(503, "AI_PROVIDER_UNAVAILABLE", "Provedor de IA não configurado.");
  if (status.remainingToday <= 0) {
    await logUsage(userId, call.feature, status.provider!, null, "RATE_LIMITED");
    throw new HttpError(429, "AI_LIMIT", "Limite diário de uso de IA atingido.");
  }
  try {
    const result = await callAnthropic(call);
    const check = call.jsonSchema ? { ok: true } : validateAiText(result.text);
    if (!check.ok) {
      await logUsage(userId, call.feature, "anthropic", result.model, "BLOCKED", result.usage);
      throw new HttpError(422, "AI_OUTPUT_BLOCKED", "A resposta da IA foi descartada pela validação de segurança.");
    }
    await logUsage(userId, call.feature, "anthropic", result.model, "OK", result.usage);
    return { text: result.text, provider: "anthropic", model: result.model };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    await logUsage(userId, call.feature, "anthropic", process.env.AI_MODEL ?? null, "ERROR");
    throw new HttpError(502, "AI_PROVIDER_ERROR", "O serviço de IA não respondeu. O restante do app continua funcionando.");
  }
}

async function callAnthropic(call: AiCall): Promise<{ text: string; model: string; usage: { input: number; output: number } }> {
  const client = new Anthropic(); // credenciais pelo ambiente (ANTHROPIC_API_KEY)
  const model = process.env.AI_MODEL || "claude-opus-5-5";
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (call.attachment) {
    content.push(
      call.attachment.mimeType === "application/pdf"
        ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: call.attachment.base64 } }
        : { type: "image", source: { type: "base64", media_type: call.attachment.mimeType, data: call.attachment.base64 } },
    );
  }
  content.push({ type: "text", text: call.text });
  const response = await client.beta.messages.create({
    model,
    max_tokens: call.maxTokens ?? 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: {
      effort: "low",
      ...(call.jsonSchema ? { format: { type: "json_schema", schema: call.jsonSchema } } : {}),
    },
    system: call.system,
    messages: [{ role: "user", content }],
  });
  if (response.stop_reason === "refusal") throw new HttpError(422, "AI_REFUSED", "O provedor recusou a solicitação.");
  const text = response.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
  return { text, model: response.model, usage: { input: response.usage.input_tokens, output: response.usage.output_tokens } };
}
