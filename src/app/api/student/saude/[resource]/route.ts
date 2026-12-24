import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/api-utils";
import {
  appointmentInput,
  applicationInput,
  checkInInput,
  createTreatmentInput,
  LOCAL_DATE,
  lotInput,
  movementInput,
  prescriptionInput,
  preferencesInput,
  symptomInput,
  symptomReportInput,
  updateTreatmentInput,
  documentUpdateInput,
  DOCUMENT_CATEGORY_KEYS,
  examInput,
  expenseInput,
  REPORT_CATEGORY_KEYS,
  travelInput,
  TRAVEL_CATEGORIES,
  type TravelCategory,
  SHARE_CATEGORY_LABEL,
  type ShareCategory,
} from "@/modules/saude/contracts";
import {
  createMealDifficulty,
  getBetweenApplications,
  getHealthEvolution,
  getJourney,
  getNutritionIntegration,
  getSiteHistory,
  JOURNEY_CATEGORIES,
  mealDifficultyInput,
  type JourneyCategory,
} from "@/modules/saude/integrated";
import * as gestao from "@/modules/saude/management";
import * as pro from "@/modules/saude/pro";
import * as life from "@/modules/saude/life";
import * as devices from "@/modules/saude/devices";
import { patientSummary, setAiConsent } from "@/modules/saude/assistant";
import { aiAvailability } from "@/modules/saude/ai";
import { isFeatureEnabled } from "@/modules/saude/flags";
import { extractDocument } from "@/modules/saude/ocr";
import { LINK_ROLES, type LinkRole } from "@/modules/saude/access";
import { syncHealthNotifications } from "@/modules/saude/notifications";
import * as saude from "@/modules/saude/service";
import { HttpError, getStudentScopeId, requireAuth } from "@/modules/tenant/guard";

/**
 * API única do Minha Saúde (aluno). O aluno vem SEMPRE da sessão autenticada:
 * nenhum identificador enviado pelo cliente substitui essa verificação, e todo
 * acesso a registro filtra por studentId no serviço.
 */
type Ctx = { params: Promise<{ resource: string }> };

async function who() {
  const user = await requireAuth();
  return { studentId: getStudentScopeId(user), userId: user.id };
}

const range = z.object({ from: LOCAL_DATE, to: LOCAL_DATE });
const idParam = z.object({ id: z.string().min(1) });
const shareCats = Object.keys(SHARE_CATEGORY_LABEL) as [ShareCategory, ...ShareCategory[]];

function q(request: Request) {
  return Object.fromEntries(new URL(request.url).searchParams.entries());
}

/** Recalcula avisos após mudanças relevantes; falha de agendamento nunca derruba o registro. */
const NOTIFY_ON = new Set(["compromissos", "estoque", "estoque-movimento", "preferencias", "checkin", "aplicacoes"]);
async function afterWrite(resource: string, studentId: string) {
  if (!NOTIFY_ON.has(resource)) return;
  try {
    await syncHealthNotifications(studentId);
  } catch (error) {
    console.error("[SAUDE_NOTIFY]", (error as Error).message);
  }
}

function notFound(resource: string): never {
  throw new HttpError(404, "RESOURCE_NOT_FOUND", `Recurso desconhecido: ${resource}`);
}

export async function GET(request: Request, ctx: Ctx) {
  try {
    const { resource } = await ctx.params;
    const { studentId } = await who();
    const params = q(request);
    switch (resource) {
      case "overview":
        return NextResponse.json(await saude.getOverview(studentId));
      case "modulo":
        return NextResponse.json({ enabled: (await saude.getProfile(studentId)).moduleEnabled });
      case "tratamentos":
        return NextResponse.json(
          params.id
            ? await saude.getTreatmentDetail(studentId, params.id)
            : { items: await saude.listTreatments(studentId) },
        );
      case "aplicacoes":
        if (params.id) return NextResponse.json({ item: await saude.getApplication(studentId, params.id) });
        return NextResponse.json(
          await saude.listApplications(studentId, {
            treatmentId: params.treatmentId,
            from: params.from,
            to: params.to,
            cursor: params.cursor,
            take: params.take ? Number(params.take) : undefined,
          }),
        );
      case "checkin":
        return NextResponse.json({ item: await saude.getCheckIn(studentId, LOCAL_DATE.parse(params.date)) });
      case "checkins": {
        const r = range.parse(params);
        return NextResponse.json({ items: await saude.listCheckIns(studentId, r.from, r.to) });
      }
      case "sintomas": {
        const r = range.parse(params);
        return NextResponse.json(await saude.listSymptoms(studentId, r.from, r.to));
      }
      case "compromissos": {
        const r = range.parse(params);
        return NextResponse.json({ items: await saude.listAppointments(studentId, r.from, r.to) });
      }
      case "calendario": {
        const r = range.parse(params);
        return NextResponse.json(await saude.getCalendar(studentId, r.from, r.to));
      }
      case "estoque":
        return NextResponse.json(await saude.getInventory(studentId));
      case "preferencias":
        return NextResponse.json(await saude.getPreferences(studentId));
      case "equipe":
        return NextResponse.json(await saude.getTeam(studentId));
      case "evolucao": {
        const r = range.parse(params);
        return NextResponse.json(await getHealthEvolution(studentId, r.from, r.to));
      }
      case "jornada": {
        const r = range.parse(params);
        const cats = (params.categorias ?? "")
          .split(",")
          .filter((c): c is JourneyCategory => c in JOURNEY_CATEGORIES);
        return NextResponse.json(await getJourney(studentId, r.from, r.to, cats));
      }
      case "entre-aplicacoes": {
        const treatmentId = z.string().min(1).parse(params.treatmentId);
        const custom = params.from && params.to ? range.parse(params) : undefined;
        const period = Math.max(0, Number(params.periodo ?? 0) || 0);
        return NextResponse.json(await getBetweenApplications(studentId, treatmentId, period, custom));
      }
      case "nutricao":
        return NextResponse.json(await getNutritionIntegration(studentId, LOCAL_DATE.parse(params.date)));
      case "locais":
        return NextResponse.json({ items: await getSiteHistory(studentId) });
      case "documentos":
        return NextResponse.json(
          await gestao.listDocuments(studentId, {
            q: params.q,
            category: params.categoria,
            order: params.ordem === "antigos" ? "oldest" : params.ordem === "nome" ? "name" : "recent",
          }),
        );
      case "documento-url": {
        const { userId } = await who();
        return NextResponse.json({
          url: await gestao.documentAccessUrl(studentId, userId, z.string().min(1).parse(params.id), params.download === "1"),
        });
      }
      case "exames":
        return NextResponse.json({ items: await gestao.listExams(studentId, params.categoria) });
      case "exame-serie":
        return NextResponse.json({ series: await gestao.examSeries(studentId, z.string().min(1).parse(params.indicador), params.nome) });
      case "despesas":
        return NextResponse.json(await gestao.getExpenses(studentId, z.coerce.number().int().min(2000).max(2100).parse(params.ano)));
      case "viagens":
        return NextResponse.json({ items: await gestao.listTravelPlans(studentId) });
      case "viagem-info":
        return NextResponse.json(await gestao.getTravelInfo(studentId, z.string().min(1).parse(params.id)));
      case "perguntas":
        return NextResponse.json({ items: await gestao.listQuestions(studentId) });
      case "vinculos":
        return NextResponse.json({ items: await pro.listPatientLinks(studentId) });
      case "assistente": {
        const { userId } = await who();
        return NextResponse.json(await patientSummary(studentId, userId, params.periodo === "mes" ? "month" : "week", params.ia === "1"));
      }
      case "ia-status": {
        const { userId } = await who();
        return NextResponse.json(await aiAvailability(userId, "PATIENT_SUMMARY", studentId));
      }
      case "dispositivos":
        return NextResponse.json(await devices.getDeviceCenter(studentId));
      case "recursos": {
        const keys = ["MODEL_3D", "FEMALE_HEALTH", "NUTRITION_BLE_SCALE", "AI_ASSISTANT", "AI_OCR"] as const;
        const entries = await Promise.all(keys.map(async (k) => [k, await isFeatureEnabled(k)] as const));
        return NextResponse.json(Object.fromEntries(entries));
      }
      case "dados":
        return NextResponse.json({ items: await devices.listDataRecords(studentId, { dataType: params.tipo, provider: params.provedor, status: params.status }) });
      case "saude-feminina": {
        const r = range.parse(params);
        return NextResponse.json(await life.getFemaleHealth(studentId, r.from, r.to));
      }
      case "feminino-linha": {
        const r = range.parse(params);
        return NextResponse.json(await life.femaleCombinedTimeline(studentId, r.from, r.to));
      }
      case "pos-tratamento":
        return NextResponse.json(await life.getPostTreatment(studentId));
      case "habitos":
        return NextResponse.json(await life.getHabits(studentId));
      case "retornos":
        return NextResponse.json({ items: await pro.patientReplies(studentId) });
      case "programas": {
        const { userId } = await who();
        return NextResponse.json({ items: await pro.listPatientPrograms(studentId, userId) });
      }
      default:
        return notFound(resource);
    }
  } catch (error) {
    return handleApiError(error);
  }
}

async function handlePOST(request: Request, ctx: Ctx) {
  try {
    const { resource } = await ctx.params;
    const { studentId, userId } = await who();
    if (resource === "documentos") {
      const form = await request.formData();
      const file = form.get("arquivo");
      if (!(file instanceof File)) throw new HttpError(400, "FILE_REQUIRED", "Selecione um arquivo.");
      const meta = z
        .object({
          title: z.string().trim().min(1).max(120),
          category: z.enum(DOCUMENT_CATEGORY_KEYS),
          documentDate: LOCAL_DATE.nullable(),
          description: z.string().trim().max(500).nullable(),
        })
        .parse({
          title: form.get("titulo") ?? file.name,
          category: form.get("categoria") ?? "OTHER",
          documentDate: (form.get("data") as string) || null,
          description: (form.get("descricao") as string) || null,
        });
      if (file.size > 10 * 1024 * 1024) throw new HttpError(413, "FILE_TOO_LARGE", "O arquivo passa de 10 MB.");
      const buffer = Buffer.from(await file.arrayBuffer());
      return NextResponse.json({ item: await gestao.uploadDocument(studentId, userId, { buffer, ...meta }) }, { status: 201 });
    }
    const body = await request.json();
    switch (resource) {
      case "exames":
        return NextResponse.json({ item: await gestao.saveExam(studentId, userId, examInput.parse(body)) }, { status: 201 });
      case "despesas":
        return NextResponse.json({ item: await gestao.saveExpense(studentId, userId, expenseInput.parse(body)) }, { status: 201 });
      case "despesa-estoque":
        return NextResponse.json(
          { item: await gestao.importLotExpense(studentId, userId, z.object({ lotId: z.string().min(1) }).parse(body).lotId) },
          { status: 201 },
        );
      case "viagens":
        return NextResponse.json({ id: await gestao.createTravelPlan(studentId, userId, travelInput.parse(body)) }, { status: 201 });
      case "viagem-checklist": {
        const cats = Object.keys(TRAVEL_CATEGORIES) as [TravelCategory, ...TravelCategory[]];
        const input = z
          .object({
            planId: z.string().min(1),
            op: z.discriminatedUnion("type", [
              z.object({ type: z.literal("toggle"), itemId: z.string().min(1), done: z.boolean() }),
              z.object({ type: z.literal("add"), category: z.enum(cats), label: z.string().trim().min(1).max(120) }),
              z.object({ type: z.literal("remove"), itemId: z.string().min(1) }),
            ]),
          })
          .parse(body);
        await gestao.updateChecklist(studentId, input.planId, input.op);
        return NextResponse.json({ ok: true });
      }
      case "ia-consentimento":
        await setAiConsent(studentId, z.object({ consent: z.boolean() }).parse(body).consent);
        return NextResponse.json({ ok: true });
      case "ocr": {
        const input = z.object({ documentId: z.string().min(1), kind: z.enum(["EXAM", "PRESCRIPTION"]) }).parse(body);
        return NextResponse.json(await extractDocument(studentId, userId, input.documentId, input.kind));
      }
      case "exame-ocr-confirmar":
        return NextResponse.json({ item: await gestao.saveExam(studentId, userId, examInput.parse(body), undefined, "EXTRACTED_CONFIRMED") }, { status: 201 });
      case "dispositivo-desconectar": {
        const keys = Object.keys(devices.PROVIDERS) as [devices.ProviderKey, ...devices.ProviderKey[]];
        const provider = z.object({ provider: z.enum(keys) }).parse(body).provider;
        if (provider === "POLAR") {
          // Polar: revoga também na própria Polar (DELETE /v3/users/{id}) antes de apagar o token
          const { polarDisconnect } = await import("@/modules/activities/polar");
          await polarDisconnect(studentId);
        } else {
          await devices.disconnectProvider(studentId, provider);
        }
        return NextResponse.json({ ok: true });
      }
      case "dado-revisao": {
        const input = z.object({ id: z.string().min(1), decision: z.enum(["CONFIRMED", "REJECTED"]) }).parse(body);
        await devices.reviewDataRecord(studentId, input.id, input.decision);
        return NextResponse.json({ ok: true });
      }
      case "ponte-token": {
        const input = z.object({ provider: z.enum(["APPLE_HEALTHKIT", "ANDROID_HEALTH_CONNECT"]), label: z.string().trim().max(60).nullable() }).parse(body);
        return NextResponse.json({ token: await devices.createBridgeToken(studentId, input.provider, input.label) }, { status: 201 });
      }
      case "strava-sync":
        return NextResponse.json(await devices.stravaSync(studentId));
      case "pesagem-alimento": {
        const input = z
          .object({ grams: z.number().positive().max(20000), foodName: z.string().trim().min(1).max(120), mealPlanMealId: z.string().min(1).nullable(), prescribedGrams: z.number().positive().max(20000).nullable(), device: z.string().trim().max(80).nullable(), manual: z.boolean() })
          .parse(body);
        const r = await devices.ingestRecords(studentId, input.manual ? "MANUAL" : "NUTRITION_SCALE", [
          {
            externalId: `food:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
            dataType: "FOOD_WEIGHT",
            valueNumeric: input.grams,
            valueText: input.foodName,
            unit: "g",
            measuredAt: new Date().toISOString(),
            endedAt: null,
            origin: input.manual ? "MANUAL" : "DEVICE",
            metadata: { mealPlanMealId: input.mealPlanMealId, prescribedGrams: input.prescribedGrams, device: input.device },
          },
        ]);
        return NextResponse.json(r, { status: 201 });
      }
      case "saude-feminina-config": {
        const input = z.object({ enabled: z.boolean(), lifeStage: z.enum(["CYCLE", "PERIMENOPAUSE", "MENOPAUSE", "OTHER"]).nullable() }).parse(body);
        await life.setFemaleHealth(studentId, input.enabled, input.lifeStage);
        return NextResponse.json({ ok: true });
      }
      case "ciclos":
        return NextResponse.json({ id: await life.saveCycle(studentId, userId, life.cycleInput.parse(body)) }, { status: 201 });
      case "registro-feminino":
        await life.saveFemaleLog(studentId, userId, life.femaleLogInput.parse(body));
        return NextResponse.json({ ok: true });
      case "tratamento-encerrar": {
        const input = z.object({ treatmentId: z.string().min(1), reason: z.enum(["COMPLETED", "INTERRUPTED_BY_PROFESSIONAL", "OTHER"]), responsible: z.string().trim().max(120).nullable() }).parse(body);
        await life.endTreatmentWithReason(studentId, userId, input.treatmentId, input.reason, input.responsible);
        return NextResponse.json({ ok: true });
      }
      case "habitos":
        return NextResponse.json({ id: await life.createHabit(studentId, life.habitInput.parse(body)) }, { status: 201 });
      case "habito-registro": {
        const input = z.object({ habitId: z.string().min(1), localDate: LOCAL_DATE, status: z.enum(["DONE", "REST"]).nullable() }).parse(body);
        await life.logHabit(studentId, input.habitId, input.localDate, input.status);
        return NextResponse.json({ ok: true });
      }
      case "vinculos-convite": {
        const roles = Object.keys(LINK_ROLES) as [LinkRole, ...LinkRole[]];
        const input = z.object({ email: z.string().email(), role: z.enum(roles), categories: z.array(z.string()) }).parse(body);
        return NextResponse.json({ id: await pro.patientInvite(studentId, userId, input) }, { status: 201 });
      }
      case "vinculo-resposta": {
        const input = z
          .object({ linkId: z.string().min(1), action: z.enum(["ACCEPT", "DECLINE", "UPDATE", "REVOKE"]), categories: z.array(z.string()).optional() })
          .parse(body);
        await pro.patientRespondLink(studentId, userId, input.linkId, input);
        return NextResponse.json({ ok: true });
      }
      case "programa-pessoal":
        return NextResponse.json(
          { id: await pro.patientCreateProgram(studentId, userId, pro.programInput.omit({ studentId: true, organizationId: true, isTemplate: true }).parse(body)) },
          { status: 201 },
        );
      case "compromisso-confirmar":
        await pro.patientConfirmAppointment(studentId, z.object({ id: z.string().min(1) }).parse(body).id);
        return NextResponse.json({ ok: true });
      case "perguntas":
        await gestao.addQuestion(studentId, z.object({ text: z.string() }).parse(body).text);
        return NextResponse.json({ ok: true }, { status: 201 });
      case "relatorio":
      case "relatorio-pdf": {
        const input = z
          .object({ from: LOCAL_DATE, to: LOCAL_DATE, categories: z.array(z.enum(REPORT_CATEGORY_KEYS)).min(1) })
          .parse(body);
        const report = await gestao.buildReport(studentId, input.from, input.to, input.categories);
        if (resource === "relatorio") return NextResponse.json(report);
        const pdf = gestao.renderReportPdf(report);
        return new NextResponse(new Uint8Array(pdf), {
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": `attachment; filename="relatorio-saude-${input.from}-a-${input.to}.pdf"`,
            "Cache-Control": "no-store",
          },
        });
      }
      case "modulo": {
        const { enabled } = z.object({ enabled: z.boolean() }).parse(body);
        await saude.setModuleEnabled(studentId, enabled);
        return NextResponse.json({ ok: true });
      }
      case "tratamentos":
        return NextResponse.json(
          await saude.createTreatment(studentId, userId, createTreatmentInput.parse(body)),
          { status: 201 },
        );
      case "prescricoes": {
        const { treatmentId, prescription } = z
          .object({ treatmentId: z.string().min(1), prescription: prescriptionInput })
          .parse(body);
        return NextResponse.json(
          await saude.addPrescriptionVersion(studentId, userId, treatmentId, prescription),
          { status: 201 },
        );
      }
      case "aplicacoes":
        return NextResponse.json(
          await saude.createApplication(studentId, userId, applicationInput.parse(body)),
          { status: 201 },
        );
      case "checkin":
        return NextResponse.json({ item: await saude.upsertCheckIn(studentId, userId, checkInInput.parse(body)) });
      case "sintomas":
        return NextResponse.json(
          { items: await saude.createSymptomReport(studentId, userId, symptomReportInput.parse(body).items) },
          { status: 201 },
        );
      case "compromissos":
        return NextResponse.json(
          { item: await saude.createAppointment(studentId, userId, appointmentInput.parse(body)) },
          { status: 201 },
        );
      case "estoque":
        return NextResponse.json({ id: await saude.createLot(studentId, userId, lotInput.parse(body)) }, { status: 201 });
      case "estoque-movimento":
        await saude.addMovement(studentId, userId, movementInput.parse(body));
        return NextResponse.json({ ok: true }, { status: 201 });
      case "preferencias":
        return NextResponse.json(await saude.setPreferences(studentId, preferencesInput.parse(body)));
      case "dificuldade-refeicao":
        return NextResponse.json(
          { id: await createMealDifficulty(studentId, userId, mealDifficultyInput.parse(body)) },
          { status: 201 },
        );
      case "equipe": {
        const input = z
          .object({
            targetType: z.enum(["TRAINER", "NUTRITIONIST"]),
            targetId: z.string().min(1),
            categories: z.array(z.enum(shareCats)),
          })
          .parse(body);
        return NextResponse.json(
          await saude.setSharing(studentId, userId, input.targetType, input.targetId, input.categories),
        );
      }
      default:
        return notFound(resource);
    }
  } catch (error) {
    return handleApiError(error);
  }
}

async function handlePATCH(request: Request, ctx: Ctx) {
  try {
    const { resource } = await ctx.params;
    const { studentId, userId } = await who();
    const { id } = idParam.parse(q(request));
    const body = await request.json();
    switch (resource) {
      case "tratamentos":
        return NextResponse.json(
          await saude.updateTreatment(studentId, userId, id, updateTreatmentInput.parse(body)),
        );
      case "aplicacoes":
        return NextResponse.json({
          item: await saude.updateApplication(
            studentId,
            userId,
            id,
            applicationInput.omit({ treatmentId: true, stock: true, clientMutationId: true }).partial().parse(body),
          ),
        });
      case "sintomas":
        return NextResponse.json({ item: await saude.updateSymptom(studentId, userId, id, symptomInput.parse(body)) });
      case "compromissos":
        return NextResponse.json({
          item: await saude.updateAppointment(studentId, userId, id, appointmentInput.parse(body)),
        });
      case "documentos":
        return NextResponse.json({ item: await gestao.updateDocument(studentId, userId, id, documentUpdateInput.parse(body)) });
      case "exames":
        return NextResponse.json({ item: await gestao.saveExam(studentId, userId, examInput.parse(body), id) });
      case "despesas":
        return NextResponse.json({ item: await gestao.saveExpense(studentId, userId, expenseInput.parse(body), id) });
      case "ciclos":
        return NextResponse.json({ id: await life.saveCycle(studentId, userId, life.cycleInput.parse(body), id) });
      case "habitos":
        await life.updateHabit(studentId, id, z.object({ paused: z.boolean().optional(), archived: z.boolean().optional(), targetPerWeek: z.number().int().min(1).max(7).optional() }).parse(body));
        return NextResponse.json({ ok: true });
      case "perguntas":
        await gestao.updateQuestion(studentId, id, z.object({ resolved: z.boolean().optional(), remove: z.boolean().optional() }).parse(body));
        return NextResponse.json({ ok: true });
      default:
        return notFound(resource);
    }
  } catch (error) {
    return handleApiError(error);
  }
}

async function handleDELETE(request: Request, ctx: Ctx) {
  try {
    const { resource } = await ctx.params;
    const { studentId, userId } = await who();
    const { id } = idParam.parse(q(request));
    switch (resource) {
      case "aplicacoes":
        await saude.deleteApplication(studentId, userId, id);
        return NextResponse.json({ ok: true });
      case "sintomas":
        await saude.deleteSymptom(studentId, userId, id);
        return NextResponse.json({ ok: true });
      case "documentos":
        await gestao.deleteDocument(studentId, userId, id);
        return NextResponse.json({ ok: true });
      case "exames":
        await gestao.deleteExam(studentId, userId, id);
        return NextResponse.json({ ok: true });
      case "despesas":
        await gestao.deleteExpense(studentId, userId, id);
        return NextResponse.json({ ok: true });
      case "viagens":
        await gestao.deleteTravelPlan(studentId, userId, id);
        return NextResponse.json({ ok: true });
      case "ciclos":
        await life.deleteCycle(studentId, userId, id);
        return NextResponse.json({ ok: true });
      default:
        return notFound(resource);
    }
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, ctx: Ctx) {
  const res = await handlePOST(request, ctx);
  if (res.ok) {
    const { resource } = await ctx.params;
    const user = await requireAuth().catch(() => null);
    if (user?.studentId) await afterWrite(resource, user.studentId);
  }
  return res;
}

export async function PATCH(request: Request, ctx: Ctx) {
  const res = await handlePATCH(request, ctx);
  if (res.ok) {
    const { resource } = await ctx.params;
    const user = await requireAuth().catch(() => null);
    if (user?.studentId) await afterWrite(resource, user.studentId);
  }
  return res;
}

export async function DELETE(request: Request, ctx: Ctx) {
  const res = await handleDELETE(request, ctx);
  if (res.ok) {
    const { resource } = await ctx.params;
    const user = await requireAuth().catch(() => null);
    if (user?.studentId) await afterWrite(resource, user.studentId);
  }
  return res;
}
