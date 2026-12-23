/**
 * OCR assistido de exames e receitas (Fase 5). Usa a camada de IA (desligada por padrão).
 * O resultado é sempre um RASCUNHO para revisão: nada é salvo sem confirmação do usuário,
 * receita fotografada nunca vira prescrição validada e nenhuma agenda é criada por OCR.
 * O documento original permanece no cofre.
 */
import { db } from "@/lib/db";
import { HttpError } from "@/modules/tenant/guard";
import { runAi, type AiAttachment } from "./ai";
import { EXAM_INDICATORS } from "./contracts";
import { readHealthDocument } from "./document-storage";

const EXAM_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    examName: { type: ["string", "null"] },
    performedOn: { type: ["string", "null"], description: "AAAA-MM-DD" },
    laboratory: { type: ["string", "null"] },
    results: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string" },
          value: { type: ["string", "null"] },
          unit: { type: ["string", "null"] },
          reference: { type: ["string", "null"] },
          confidence: { type: "string", enum: ["high", "medium", "low"] },
        },
        required: ["name", "value", "unit", "reference", "confidence"],
      },
    },
  },
  required: ["examName", "performedOn", "laboratory", "results"],
} as const;

const PRESCRIPTION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    date: { type: ["string", "null"] },
    prescriber: { type: ["string", "null"] },
    medications: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string" },
          text: { type: "string", description: "trecho como está escrito na receita" },
          confidence: { type: "string", enum: ["high", "medium", "low"] },
        },
        required: ["name", "text", "confidence"],
      },
    },
  },
  required: ["date", "prescriber", "medications"],
} as const;

const SYSTEM =
  "Você transcreve documentos de saúde. Copie apenas o que está escrito; quando não tiver certeza, use confidence 'low' e não complete valores. Não interprete resultados, não comente se estão normais e não recomende nada.";

/** Mapeia o nome lido ao indicador conhecido (sem conversão de unidade). */
export function matchIndicator(name: string): keyof typeof EXAM_INDICATORS {
  const n = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (/glicad|hba1c|a1c/.test(n)) return "HBA1C";
  if (/glicose|glicemia/.test(n)) return "GLUCOSE";
  if (/colesterol total/.test(n)) return "CHOL_TOTAL";
  if (/\bhdl\b/.test(n)) return "HDL";
  if (/\bldl\b/.test(n)) return "LDL";
  if (/triglicer/.test(n)) return "TRIGLYCERIDES";
  if (/vitamina d|25.?oh/.test(n)) return "VIT_D";
  if (/b12|cobalamina/.test(n)) return "VIT_B12";
  if (/creatinina/.test(n)) return "CREATININE";
  if (/ureia/.test(n)) return "UREA";
  if (/\btgo\b|\bast\b/.test(n)) return "AST";
  if (/\btgp\b|\balt\b/.test(n)) return "ALT";
  if (/gama|ggt/.test(n)) return "GGT";
  return "CUSTOM";
}

export async function extractDocument(studentId: string, userId: string, documentId: string, kind: "EXAM" | "PRESCRIPTION") {
  const doc = await db.healthDocument.findFirst({ where: { id: documentId, studentId, deletedAt: null } });
  if (!doc) throw new HttpError(404, "DOCUMENT_NOT_FOUND", "Documento não encontrado.");
  const buffer = await readHealthDocument(doc.storageKey);
  const attachment: AiAttachment = { mimeType: doc.mimeType as AiAttachment["mimeType"], base64: buffer.toString("base64") };
  const r = await runAi(
    userId,
    {
      feature: "OCR",
      system: SYSTEM,
      text: kind === "EXAM" ? "Transcreva os dados do exame." : "Transcreva os dados da receita, sem montar agenda nem dose.",
      attachment,
      jsonSchema: kind === "EXAM" ? (EXAM_SCHEMA as unknown as Record<string, unknown>) : (PRESCRIPTION_SCHEMA as unknown as Record<string, unknown>),
      maxTokens: 8000,
    },
    studentId,
  );
  let parsed: unknown;
  try {
    parsed = JSON.parse(r.text);
  } catch {
    throw new HttpError(502, "OCR_PARSE_FAILED", "Não foi possível ler o retorno do OCR.");
  }
  await db.healthDocumentAccessLog.create({ data: { documentId, studentId, actorUserId: userId, action: "VIEW" } });
  if (kind === "EXAM") {
    const e = parsed as { examName: string | null; performedOn: string | null; laboratory: string | null; results: Array<{ name: string; value: string | null; unit: string | null; reference: string | null; confidence: string }> };
    return {
      kind,
      draft: {
        name: e.examName,
        performedOn: e.performedOn && /^\d{4}-\d{2}-\d{2}$/.test(e.performedOn) ? e.performedOn : null,
        laboratory: e.laboratory,
        results: e.results.map((x) => ({ ...x, indicatorCode: matchIndicator(x.name), lowConfidence: x.confidence !== "high" })),
      },
      documentId,
      notice: "Rascunho extraído automaticamente. Confira cada campo antes de salvar.",
    };
  }
  const p = parsed as { date: string | null; prescriber: string | null; medications: Array<{ name: string; text: string; confidence: string }> };
  return {
    kind,
    draft: { ...p, medications: p.medications.map((m) => ({ ...m, lowConfidence: m.confidence !== "high" })) },
    documentId,
    notice: "Texto lido da receita, apenas para conferência. Ele não cria tratamento, prescrição validada nem agenda.",
  };
}
