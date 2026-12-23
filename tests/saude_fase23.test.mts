import "dotenv/config";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { db } from "../src/lib/db";
import { addDaysToLocalDate, formatLocalDate, getLocalDayOfWeek } from "../src/lib/timezone";
import { detectDocumentType, signDocumentToken, verifyDocumentToken } from "../src/modules/saude/document-storage";
import {
  createMealDifficulty,
  getBetweenApplications,
  getHealthEvolution,
  getJourney,
  getNutritionIntegration,
} from "../src/modules/saude/integrated";
import * as gestao from "../src/modules/saude/management";
import { syncHealthNotifications } from "../src/modules/saude/notifications";
import * as saude from "../src/modules/saude/service";

const code = (expected: string) => (error: unknown) => (error as { code?: string }).code === expected;
const TAG = `teste-saude23-${Date.now()}`;
const PDF = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n", "latin1");

describe("Minha Saúde — fases 2 e 3 (banco de desenvolvimento)", () => {
  let A = "";
  let uA = "";
  let B = "";
  let uB = "";
  let today = "";
  let treatmentId = "";

  before(async () => {
    const mk = (s: string) =>
      db.user.create({
        data: { name: `Teste ${s}`, email: `${TAG}-${s}@teste.local`, passwordHash: "x", role: "STUDENT", studentProfile: { create: {} } },
        include: { studentProfile: true },
      });
    const a = await mk("a");
    const b = await mk("b");
    A = a.studentProfile!.id;
    uA = a.id;
    B = b.studentProfile!.id;
    uB = b.id;
    today = formatLocalDate(new Date(), "America/Sao_Paulo");
    const t = await saude.createTreatment(A, uA, {
      medicationName: "Medicamento Teste",
      activeIngredient: null,
      manufacturer: null,
      presentation: "Caneta teste",
      concentrationMgPerMl: null,
      startedOn: addDaysToLocalDate(today, -20),
      nextVisitDate: null,
      notes: null,
      hasPrescription: true,
      prescription: {
        prescribedDoseMg: 5,
        prescribedVolumeMl: null,
        scheduleType: "WEEKLY",
        intervalDays: null,
        weekday: getLocalDayOfWeek(addDaysToLocalDate(today, -14)),
        timeOfDay: "09:00",
        effectiveFrom: addDaysToLocalDate(today, -20),
        prescriberName: null,
        notes: null,
      },
    });
    treatmentId = t.id;
    for (const d of [-14, -7]) {
      await saude.createApplication(A, uA, {
        treatmentId,
        localDate: addDaysToLocalDate(today, d),
        localTime: "09:00",
        doseMg: 5,
        volumeMl: null,
        site: "THIGH_LEFT",
        siteNotes: null,
        lotNumber: null,
        expiresOn: null,
        notes: null,
        stock: null,
        clientMutationId: `${TAG}-app-${d}`,
      });
    }
    await db.bodyAssessment.create({
      data: { studentId: A, measuredAt: new Date(), localDate: addDaysToLocalDate(today, -5), weightKg: 80.4, sourceType: "MANUAL_SIMPLE" },
    });
    await db.hydrationLog.create({ data: { studentId: A, volumeMl: 500, containerLabel: "Copo", localDate: addDaysToLocalDate(today, -3) } });
    await saude.upsertCheckIn(A, uA, {
      localDate: addDaysToLocalDate(today, -3),
      appetite: 2,
      energy: 3,
      sleep: 4,
      wellbeing: 3,
      satiety: 4,
      trainingReadiness: null,
      mealQuality: null,
      bowel: null,
      noSymptoms: true,
      symptoms: [],
      notes: null,
    });
  });

  after(async () => {
    const docs = await db.healthDocument.findMany({ where: { studentId: { in: [A, B] } }, select: { storageKey: true } });
    for (const d of docs) await fs.rm(path.resolve("data/private-health-docs", d.storageKey), { force: true });
    await db.user.deleteMany({ where: { email: { startsWith: TAG } } });
    await db.$disconnect();
  });

  it("evolução: peso real com origem; composição vazia quando só há peso (sem estimativa)", async () => {
    const evo = await getHealthEvolution(A, addDaysToLocalDate(today, -30), today);
    assert.equal(evo.weight.length, 1);
    assert.equal(evo.weight[0].source, "MANUAL_SIMPLE");
    assert.equal(evo.metrics.length, 0);
    assert.equal(evo.complementary.hydrationAvgMl, 500);
    assert.deepEqual(evo.complementary.wellbeing.map((w) => w.value), [3]);
  });

  it("jornada lê eventos reais dos módulos sem gravar cópias", async () => {
    const before = await db.healthRecordRevision.count({ where: { studentId: A } });
    const j = await getJourney(A, addDaysToLocalDate(today, -30), today);
    const cats = new Set(j.events.map((e) => e.category));
    for (const c of ["TREATMENT", "APPLICATION", "BODY", "CHECKIN"]) assert.ok(cats.has(c as never), c);
    assert.equal(j.counts.APPLICATION, 2);
    assert.equal(await db.healthRecordRevision.count({ where: { studentId: A } }), before);
    const onlyApps = await getJourney(A, addDaysToLocalDate(today, -30), today, ["APPLICATION"]);
    assert.ok(onlyApps.events.every((e) => e.category === "APPLICATION"));
    assert.equal((await getJourney(B, addDaysToLocalDate(today, -30), today)).events.length, 0, "outro aluno não vê nada");
  });

  it("entre aplicações: períodos pelas datas registradas, sem preencher futuro nem dias vazios", async () => {
    const r = await getBetweenApplications(A, treatmentId, 0);
    assert.equal(r.periods.length, 2);
    assert.equal(r.range?.from, addDaysToLocalDate(today, -7));
    assert.equal(r.range?.to, today);
    assert.ok(r.days.every((d) => d.date <= today));
    const withCheckin = r.days.find((d) => d.date === addDaysToLocalDate(today, -3))!;
    assert.equal(withCheckin.appetite, 2);
    assert.equal(withCheckin.hydrationMl, 500);
    const empty = r.days.find((d) => d.date === addDaysToLocalDate(today, -4))!;
    assert.equal(empty.appetite, null);
    assert.equal(empty.hydrationMl, null);
    await assert.rejects(getBetweenApplications(B, treatmentId, 0), code("TREATMENT_NOT_FOUND"));
  });

  it("nutrição: sem plano mostra vazio; dificuldade em refeição alheia é recusada", async () => {
    const n = await getNutritionIntegration(A, today);
    assert.equal(n.plan, null);
    const id = await createMealDifficulty(A, uA, { localDate: today, mealPlanMealId: null, mealTitle: "Almoço", reasons: ["LOW_APPETITE"], notes: null });
    assert.ok(id);
    const other = await db.mealPlanMeal.findFirst({ where: { mealPlan: { studentId: { not: A } } }, select: { id: true } });
    if (other) {
      await assert.rejects(
        createMealDifficulty(A, uA, { localDate: today, mealPlanMealId: other.id, mealTitle: "X", reasons: ["NAUSEA"], notes: null }),
        code("MEAL_NOT_FOUND"),
      );
    }
    await assert.rejects(
      createMealDifficulty(A, uA, { localDate: addDaysToLocalDate(today, 2), mealPlanMealId: null, mealTitle: "X", reasons: ["NAUSEA"], notes: null }),
      code("FUTURE_DATE"),
    );
  });

  it("cofre: valida conteúdo, guarda fora de public/, isola por aluno e registra acessos", async () => {
    assert.equal(detectDocumentType(PDF)?.mimeType, "application/pdf");
    assert.equal(detectDocumentType(Buffer.from("<script>alert(1)</script>")), null);
    await assert.rejects(
      gestao.uploadDocument(A, uA, { buffer: Buffer.from("texto qualquer, não é PDF"), title: "x", category: "OTHER", documentDate: null, description: null }),
      code("UNSUPPORTED_FILE"),
    );
    const doc = await gestao.uploadDocument(A, uA, { buffer: PDF, title: "Receita", category: "PRESCRIPTION", documentDate: today, description: null });
    const row = await db.healthDocument.findUniqueOrThrow({ where: { id: doc.id } });
    assert.ok(!row.storageKey.includes("public"));
    await fs.access(path.resolve("data/private-health-docs", row.storageKey));
    // URL temporária só vale para o próprio usuário.
    const token = signDocumentToken(doc.id, uA);
    assert.equal(verifyDocumentToken(token, doc.id, uA), true);
    assert.equal(verifyDocumentToken(token, doc.id, uB), false);
    await assert.rejects(gestao.getDocumentForServing(B, uB, doc.id, "VIEW"), code("DOCUMENT_NOT_FOUND"));
    await assert.rejects(gestao.documentAccessUrl(B, uB, doc.id, false), code("DOCUMENT_NOT_FOUND"));
    await gestao.getDocumentForServing(A, uA, doc.id, "VIEW");
    const actions = (await db.healthDocumentAccessLog.findMany({ where: { documentId: doc.id } })).map((l) => l.action);
    assert.ok(actions.includes("UPLOAD") && actions.includes("VIEW"));
    const listed = await gestao.listDocuments(A, { q: "rece" });
    assert.equal(listed.items.length, 1);
    await gestao.deleteDocument(A, uA, doc.id);
    await assert.rejects(fs.access(path.resolve("data/private-health-docs", row.storageKey)));
    assert.equal((await gestao.listDocuments(A)).items.length, 0);
  });

  it("exames: vários indicadores; séries separadas por unidade, sem conversão", async () => {
    const base = { category: "LAB" as const, laboratory: "Lab X", requestedBy: null, notes: null, documentId: null };
    await gestao.saveExam(A, uA, {
      ...base,
      name: "Perfil 1",
      performedOn: addDaysToLocalDate(today, -60),
      results: [
        { indicatorCode: "GLUCOSE", customName: null, valueNumeric: 92, valueText: null, unit: "mg/dL", referenceText: "70 a 99" },
        { indicatorCode: "HBA1C", customName: null, valueNumeric: 5.4, valueText: null, unit: "%", referenceText: null },
      ],
    });
    await gestao.saveExam(A, uA, {
      ...base,
      name: "Perfil 2",
      performedOn: addDaysToLocalDate(today, -10),
      results: [{ indicatorCode: "GLUCOSE", customName: null, valueNumeric: 5.1, valueText: null, unit: "mmol/L", referenceText: null }],
    });
    const series = await gestao.examSeries(A, "GLUCOSE");
    assert.equal(series.length, 2, "mg/dL e mmol/L não se misturam");
    assert.ok(series.every((s) => s.points.length === 1));
    assert.equal((await gestao.examSeries(B, "GLUCOSE")).length, 0);
  });

  it("despesas: compra do estoque entra uma única vez; totais em reais", async () => {
    const lotId = await saude.createLot(A, uA, {
      treatmentId,
      medicationName: "Medicamento Teste",
      presentation: null,
      stockUnit: "caixa",
      quantityPurchased: 1,
      boxes: 1,
      devices: null,
      lotNumber: "L9",
      expiresOn: null,
      purchasedOn: today,
      pricePaid: 620.5,
      store: "Farmácia",
      notes: null,
    });
    const year = Number(today.slice(0, 4));
    let exp = await gestao.getExpenses(A, year);
    assert.equal(exp.pendingInventoryPurchases.length, 1);
    await gestao.importLotExpense(A, uA, lotId);
    await assert.rejects(gestao.importLotExpense(A, uA, lotId), code("ALREADY_IMPORTED"));
    await gestao.saveExpense(A, uA, {
      description: "Consulta",
      category: "CONSULTATION",
      amount: 300,
      paidOn: today,
      paymentMethod: "PIX",
      store: null,
      receiptDocumentId: null,
      notes: null,
    });
    exp = await gestao.getExpenses(A, year);
    assert.equal(exp.pendingInventoryPurchases.length, 0);
    assert.equal(exp.yearTotal, 920.5);
    assert.equal(exp.byCategory[0].category, "MEDICATION");
    await assert.rejects(gestao.importLotExpense(B, uB, lotId), code("LOT_NOT_FOUND"));
  });

  it("viagem: checklist padrão e agenda original preservada (sem ajuste por fuso)", async () => {
    const before = await db.healthPrescriptionVersion.findMany({ where: { treatmentId } });
    const id = await gestao.createTravelPlan(A, uA, {
      startDate: today,
      endDate: addDaysToLocalDate(today, 10),
      destination: "Lisboa",
      destinationTimezone: "Europe/Lisbon",
      notes: null,
    });
    const plans = await gestao.listTravelPlans(A);
    assert.ok(plans[0].items.length >= 5);
    await gestao.updateChecklist(A, id, { type: "toggle", itemId: plans[0].items[0].id, done: true });
    const info = await gestao.getTravelInfo(A, id);
    assert.ok(info.schedule[0].dates.every((d) => d.time === "09:00"), "horário prescrito intacto");
    const after = await db.healthPrescriptionVersion.findMany({ where: { treatmentId } });
    assert.deepEqual(after.map((v) => v.timeOfDay), before.map((v) => v.timeOfDay));
    await assert.rejects(gestao.getTravelInfo(B, id), code("TRAVEL_NOT_FOUND"));
  });

  it("relatório: seções escolhidas, agendadas sem confirmação, perguntas e PDF válido", async () => {
    await gestao.addQuestion(A, "Posso treinar no dia da aplicação?");
    const r = await gestao.buildReport(A, addDaysToLocalDate(today, -30), today, ["TREATMENT", "APPLICATIONS", "QUESTIONS", "SYMPTOMS"]);
    assert.deepEqual(r.sections.map((s) => s.key), ["TREATMENT", "APPLICATIONS", "SYMPTOMS", "QUESTIONS"]);
    const apps = r.sections.find((s) => s.key === "APPLICATIONS")!;
    assert.equal(apps.lines.filter((l) => l.includes("Medicamento Teste ·")).length, 2);
    assert.ok(r.sections.find((s) => s.key === "TREATMENT")!.lines.some((l) => l.includes("informada pelo paciente")));
    assert.ok(r.sections.find((s) => s.key === "SYMPTOMS")!.missing?.includes("não significa ausência"));
    const pdf = gestao.renderReportPdf(r);
    assert.equal(pdf.subarray(0, 5).toString("latin1"), "%PDF-");
    assert.equal(await db.healthReport.count({ where: { studentId: A } }), 1);
  });

  it("notificações: agenda consulta com texto neutro, sem duplicar, e cancela ao desligar a categoria", async () => {
    await saude.setPreferences(A, {
      enabledCategories: ["APPOINTMENT"],
      leadMinutes: 60,
      checkInTime: "20:00",
      lowStockThreshold: 0,
      showMedicationOnLock: false,
    });
    await saude.createAppointment(A, uA, {
      kind: "MEDICAL",
      title: "Consulta",
      localDate: addDaysToLocalDate(today, 5),
      localTime: "10:00",
      professionalName: null,
      location: null,
      notes: null,
    });
    await syncHealthNotifications(A);
    await syncHealthNotifications(A);
    const pending = await db.scheduledNotification.findMany({ where: { userId: uA, status: "PENDING", dedupeKey: { startsWith: "saude:appt:" } } });
    assert.equal(pending.length, 1, "idempotente");
    assert.ok(!/medicamento teste/i.test(`${pending[0].title} ${pending[0].body}`));
    await saude.setPreferences(A, { enabledCategories: [], leadMinutes: 60, checkInTime: "20:00", lowStockThreshold: 0, showMedicationOnLock: false });
    await syncHealthNotifications(A);
    assert.equal(
      await db.scheduledNotification.count({ where: { userId: uA, status: "PENDING", dedupeKey: { startsWith: "saude:appt:" } } }),
      0,
    );
  });
});
