import "dotenv/config";
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { db } from "../src/lib/db";
import { addDaysToLocalDate, formatLocalDate, getLocalDayOfWeek } from "../src/lib/timezone";
import {
  applicationInput,
  checkInInput,
  needsSafetyNotice,
  prescriptionInput,
  ROLE_SHARE_OPTIONS,
} from "../src/modules/saude/contracts";
import {
  deriveTreatmentStatus,
  divergenceNote,
  lotBalance,
  nextScheduled,
  scheduledDatesInRange,
  scheduledState,
  stockAlerts,
  versionOnDate,
} from "../src/modules/saude/rules";
import * as saude from "../src/modules/saude/service";

const code = (expected: string) => (error: unknown) => (error as { code?: string }).code === expected;
const TAG = `teste-saude-${Date.now()}`;

describe("Minha Saúde — regras puras", () => {
  const weekly = {
    scheduleType: "WEEKLY",
    intervalDays: null,
    weekday: 0, // domingo
    timeOfDay: "09:00",
    effectiveFrom: "2026-12-06",
    effectiveTo: null,
  };

  it("agenda semanal cai só no dia prescrito, a partir da vigência", () => {
    const dates = scheduledDatesInRange([weekly], "2026-12-01", "2026-12-31").map((d) => d.date);
    assert.deepEqual(dates, ["2026-12-06", "2026-12-13", "2026-12-20", "2026-12-27"]);
  });

  it("agenda a cada N dias é ancorada na vigência, não na última aplicação", () => {
    const v = { ...weekly, scheduleType: "EVERY_N_DAYS", intervalDays: 10, weekday: null };
    const dates = scheduledDatesInRange([v], "2026-12-06", "2026-12-31").map((d) => d.date);
    assert.deepEqual(dates, ["2026-12-06", "2026-12-16", "2026-12-26"]);
  });

  it("próxima aplicação segue a prescrição e nunca compensa atraso", () => {
    // Hoje é terça 2026-12-22; a última prescrita (dom 20) não foi feita; a próxima continua dom 27.
    const n = nextScheduled([weekly], "2026-12-22");
    assert.equal(n?.date, "2026-12-27");
    assert.equal(getLocalDayOfWeek(n!.date), 0);
  });

  it("versões: a mais recente vence e a anterior é encerrada na véspera", () => {
    const v1 = { ...weekly, effectiveTo: "2026-12-19", version: 1 };
    const v2 = { ...weekly, weekday: 3, effectiveFrom: "2026-12-20", version: 2 };
    const dates = scheduledDatesInRange([v1, v2], "2026-12-06", "2026-12-24").map((d) => d.date);
    // v1 (domingos) vale até 19/12; v2 (quartas) começa em 20/12.
    assert.deepEqual(dates, ["2026-12-06", "2026-12-13", "2026-12-23"]);
    assert.equal(versionOnDate([v1, v2], "2026-12-10")?.version, 1);
    assert.equal(versionOnDate([v1, v2], "2026-12-21")?.version, 2);
  });

  it("agendada ≠ realizada: passado sem registro fica 'sem confirmação'", () => {
    assert.equal(scheduledState("2026-12-20", "2026-12-23", false), "UNCONFIRMED");
    assert.equal(scheduledState("2026-12-20", "2026-12-23", true), "REGISTERED");
    assert.equal(scheduledState("2026-12-27", "2026-12-23", false), "SCHEDULED");
  });

  it("divergência é neutra, só aparece quando há diferença, e não converte mg em mL", () => {
    assert.equal(
      divergenceNote({ doseMg: 5, volumeMl: null, prescribedDoseMg: 5, prescribedVolumeMl: 0.5 }),
      null,
    );
    const note = divergenceNote({ doseMg: 7.5, volumeMl: null, prescribedDoseMg: 5, prescribedVolumeMl: null });
    assert.ok(note?.includes("7,5 mg") && note.includes("conferir com o profissional"));
    assert.ok(!/\bmL\b/.test(note ?? ""), "não deve citar volume que o usuário não informou");
  });

  it("status do tratamento: ativo, pausado, encerrado", () => {
    const now = new Date();
    assert.equal(deriveTreatmentStatus({ active: true, pausedAt: null, endedAt: null }), "ACTIVE");
    assert.equal(deriveTreatmentStatus({ active: true, pausedAt: now, endedAt: null }), "PAUSED");
    assert.equal(deriveTreatmentStatus({ active: false, pausedAt: null, endedAt: now }), "ENDED");
  });

  it("alertas de estoque: baixo, validade próxima, vencido; sem estimar doses", () => {
    const lots = [
      { id: "a", label: "Lote A", balance: 1, expiresOn: "2026-12-30", stockUnit: "caixa" },
      { id: "b", label: "Lote B", balance: 1, expiresOn: "2026-12-01", stockUnit: "caixa" },
    ];
    const kinds = stockAlerts(lots, "2026-12-23", 2).map((a) => a.kind);
    assert.ok(kinds.includes("EXPIRING_SOON") && kinds.includes("EXPIRED") && kinds.includes("LOW_STOCK"));
    assert.equal(lotBalance([{ quantity: 2 }, { quantity: -1 }]), 1);
  });

  it("check-in: 'Nenhum' é exclusivo; escalas 1–5; aviso de segurança para sintoma intenso", () => {
    const base = {
      localDate: "2026-12-23",
      appetite: 3,
      energy: 3,
      sleep: 3,
      wellbeing: 3,
      satiety: null,
      trainingReadiness: null,
      mealQuality: null,
      bowel: null,
      notes: null,
    };
    assert.ok(checkInInput.safeParse({ ...base, noSymptoms: true, symptoms: [] }).success);
    assert.ok(!checkInInput.safeParse({ ...base, noSymptoms: true, symptoms: ["NAUSEA"] }).success);
    assert.ok(!checkInInput.safeParse({ ...base, noSymptoms: false, symptoms: [], appetite: 6 }).success);
    assert.equal(needsSafetyNotice([{ symptomCode: "NAUSEA", intensity: "MILD" }]), false);
    assert.equal(needsSafetyNotice([{ symptomCode: "HEADACHE", intensity: "SEVERE" }]), true);
    assert.equal(needsSafetyNotice([{ symptomCode: "VOMITING", intensity: "MODERATE" }]), true);
  });

  it("prescrição exige dia (semanal) ou intervalo (a cada N dias); mg e mL são independentes", () => {
    const ok = {
      prescribedDoseMg: 5,
      prescribedVolumeMl: null,
      scheduleType: "WEEKLY",
      intervalDays: null,
      weekday: 0,
      timeOfDay: "09:00",
      effectiveFrom: "2026-12-06",
      prescriberName: null,
      notes: null,
    };
    assert.ok(prescriptionInput.safeParse(ok).success);
    assert.ok(!prescriptionInput.safeParse({ ...ok, weekday: null }).success);
    assert.ok(!prescriptionInput.safeParse({ ...ok, scheduleType: "EVERY_N_DAYS" }).success);
    assert.ok(!prescriptionInput.safeParse({ ...ok, prescribedDoseMg: -1 }).success);
  });

  it("aplicação não aceita dose negativa e campos extras de recomendação não existem", () => {
    const base = {
      treatmentId: "t",
      localDate: "2026-12-20",
      localTime: null,
      doseMg: null,
      volumeMl: null,
      site: "NOT_INFORMED",
      siteNotes: null,
      lotNumber: null,
      expiresOn: null,
      notes: null,
      stock: null,
      clientMutationId: null,
    };
    assert.ok(applicationInput.safeParse(base).success);
    assert.ok(!applicationInput.safeParse({ ...base, doseMg: -2 }).success);
    assert.ok(!applicationInput.safeParse({ ...base, site: "OUTRO_LUGAR" }).success);
  });
});

describe("Minha Saúde — serviço (banco de desenvolvimento)", () => {
  let studentA = "";
  let userA = "";
  let studentB = "";
  let userB = "";
  let trainerId = "";
  let today = "";
  let treatmentId = "";

  const prescription = (over: Partial<Parameters<typeof saude.addPrescriptionVersion>[3]> = {}) => ({
    prescribedDoseMg: 5,
    prescribedVolumeMl: null,
    scheduleType: "WEEKLY" as const,
    intervalDays: null,
    weekday: getLocalDayOfWeek(addDaysToLocalDate(today, -10)),
    timeOfDay: "09:00",
    effectiveFrom: addDaysToLocalDate(today, -30),
    prescriberName: "Dra. Teste",
    notes: null,
    ...over,
  });

  before(async () => {
    const mk = async (suffix: string, role: "STUDENT" | "TRAINER") =>
      db.user.create({
        data: {
          name: `Teste Saúde ${suffix}`,
          email: `${TAG}-${suffix}@teste.local`,
          passwordHash: "x",
          role,
          ...(role === "STUDENT"
            ? { studentProfile: { create: {} } }
            : { trainerProfile: { create: { approvalStatus: "APPROVED" } } }),
        },
        include: { studentProfile: true, trainerProfile: true },
      });
    const a = await mk("a", "STUDENT");
    const b = await mk("b", "STUDENT");
    const t = await mk("t", "TRAINER");
    studentA = a.studentProfile!.id;
    userA = a.id;
    studentB = b.studentProfile!.id;
    userB = b.id;
    trainerId = t.trainerProfile!.id;
    await db.trainerStudent.create({ data: { trainerId, studentId: studentA } });
    today = formatLocalDate(new Date(), "America/Sao_Paulo");
  });

  after(async () => {
    await db.user.deleteMany({ where: { email: { startsWith: TAG } } });
    await db.$disconnect();
  });

  it("cria tratamento com versão 1 informada pelo usuário e lembrete neutro", async () => {
    const t = await saude.createTreatment(studentA, userA, {
      medicationName: "Mounjaro",
      activeIngredient: "Tirzepatida",
      manufacturer: null,
      presentation: "Caneta 2,5 mg/0,5 mL",
      concentrationMgPerMl: null,
      startedOn: addDaysToLocalDate(today, -30),
      nextVisitDate: null,
      notes: null,
      hasPrescription: true,
      prescription: prescription(),
    });
    treatmentId = t.id;
    assert.equal(t.status, "ACTIVE");
    assert.equal(t.versionsCount, 1);
    assert.equal(t.currentVersion?.source, "USER_INFORMED");
    assert.ok(t.nextScheduled);
    const row = await db.medicationTreatment.findUniqueOrThrow({ where: { id: t.id } });
    const reminder = await db.routineReminder.findUniqueOrThrow({ where: { id: row.reminderId! } });
    assert.ok(!/mounjaro/i.test(`${reminder.title} ${reminder.message ?? ""}`), "lembrete não cita o medicamento");
  });

  it("bloqueia produto irregular", async () => {
    await assert.rejects(
      saude.createTreatment(studentA, userA, {
        medicationName: "Retatrutida manipulada",
        activeIngredient: null,
        manufacturer: null,
        presentation: null,
        concentrationMgPerMl: null,
        startedOn: today,
        nextVisitDate: null,
        notes: null,
        hasPrescription: true,
        prescription: prescription(),
      }),
      code("PRODUCT_NOT_ALLOWED"),
    );
  });

  it("registra aplicação passada, sinaliza divergência sem alterar a prescrição", async () => {
    const r = await saude.createApplication(studentA, userA, {
      treatmentId,
      localDate: addDaysToLocalDate(today, -10),
      localTime: "09:10",
      doseMg: 7.5,
      volumeMl: null,
      site: "ABDOMEN_LEFT",
      siteNotes: null,
      lotNumber: "L1",
      expiresOn: null,
      notes: "ok",
      stock: null,
      clientMutationId: "mut-aaaaaaaa-1",
    });
    assert.equal(r.application.doseMg, 7.5);
    assert.ok(r.warnings.some((w) => w.includes("conferir com o profissional")));
    const detail = await saude.getTreatmentDetail(studentA, treatmentId);
    assert.equal(detail.currentVersion?.prescribedDoseMg, 5, "prescrição original intacta");
    assert.ok(r.application.prescriptionVersionId, "vinculada à versão vigente");
  });

  it("idempotência por clientMutationId e bloqueio de duplicidade e de data futura", async () => {
    const base = {
      treatmentId,
      localDate: addDaysToLocalDate(today, -10),
      localTime: "09:10",
      doseMg: 7.5,
      volumeMl: null,
      site: "ABDOMEN_LEFT" as const,
      siteNotes: null,
      lotNumber: null,
      expiresOn: null,
      notes: null,
      stock: null,
    };
    const again = await saude.createApplication(studentA, userA, { ...base, clientMutationId: "mut-aaaaaaaa-1" });
    assert.equal(again.warnings.length, 0);
    assert.equal(await db.medicationApplication.count({ where: { studentId: studentA, deletedAt: null } }), 1);
    await assert.rejects(
      saude.createApplication(studentA, userA, { ...base, clientMutationId: "mut-aaaaaaaa-2" }),
      code("DUPLICATE_APPLICATION"),
    );
    await assert.rejects(
      saude.createApplication(studentA, userA, {
        ...base,
        localDate: addDaysToLocalDate(today, 3),
        localTime: null,
        clientMutationId: null,
      }),
      code("FUTURE_DATE"),
    );
  });

  it("nova prescrição cria versão 2 e preserva a anterior e as aplicações ligadas", async () => {
    const detail = await saude.addPrescriptionVersion(
      studentA,
      userA,
      treatmentId,
      prescription({ prescribedDoseMg: 7.5, effectiveFrom: addDaysToLocalDate(today, -2) }),
    );
    assert.equal(detail.versionsCount, 2);
    assert.equal(detail.versions.length, 2);
    const v1 = detail.versions.find((v) => v.version === 1)!;
    assert.equal(v1.prescribedDoseMg, 5);
    assert.equal(v1.effectiveTo, addDaysToLocalDate(today, -3));
    const app = await db.medicationApplication.findFirstOrThrow({ where: { studentId: studentA } });
    assert.equal(app.prescriptionVersionId, v1.id, "aplicação antiga continua na versão 1");
    await assert.rejects(
      saude.addPrescriptionVersion(studentA, userA, treatmentId, prescription({ effectiveFrom: addDaysToLocalDate(today, -40) })),
      code("VERSION_DATE_INVALID"),
    );
  });

  it("estoque: entrada, consumo confirmado, saldo insuficiente não altera, correção ao excluir", async () => {
    const lotId = await saude.createLot(studentA, userA, {
      treatmentId,
      medicationName: "Mounjaro",
      presentation: "Caneta",
      stockUnit: "caixa",
      quantityPurchased: 2,
      boxes: 2,
      devices: null,
      lotNumber: "MJ1",
      expiresOn: addDaysToLocalDate(today, 200),
      purchasedOn: today,
      pricePaid: 620,
      store: "Farmácia",
      notes: null,
    });
    const mk = (date: string, qty: number, id: string) =>
      saude.createApplication(studentA, userA, {
        treatmentId,
        localDate: date,
        localTime: null,
        doseMg: 7.5,
        volumeMl: null,
        site: "NOT_INFORMED",
        siteNotes: null,
        lotNumber: null,
        expiresOn: null,
        notes: null,
        stock: { lotId, quantity: qty },
        clientMutationId: id,
      });
    const ok = await mk(addDaysToLocalDate(today, -20), 1, "mut-stock-0001");
    let inv = await saude.getInventory(studentA);
    assert.equal(inv.lots[0].balance, 1);
    const tooMuch = await mk(addDaysToLocalDate(today, -21), 5, "mut-stock-0002");
    assert.ok(tooMuch.warnings.some((w) => w.includes("estoque não foi alterado")));
    inv = await saude.getInventory(studentA);
    assert.equal(inv.lots[0].balance, 1, "saldo intacto");
    await saude.deleteApplication(studentA, userA, ok.application.id);
    inv = await saude.getInventory(studentA);
    assert.equal(inv.lots[0].balance, 2, "consumo estornado por correção");
    assert.ok(inv.lots[0].movements.some((m) => m.type === "CORRECTION"));
    await assert.rejects(
      saude.addMovement(studentA, userA, { lotId, type: "DISCARD", quantity: 5, reason: "vencido" }),
      code("INSUFFICIENT_STOCK"),
    );
    await saude.addMovement(studentA, userA, { lotId, type: "DISCARD", quantity: 1, reason: "danificada" });
    inv = await saude.getInventory(studentA);
    assert.equal(inv.lots[0].balance, 1);
  });

  it("toda alteração grava revisão antes/depois", async () => {
    const app = await db.medicationApplication.findFirstOrThrow({
      where: { studentId: studentA, deletedAt: null, notes: "ok" },
    });
    await saude.updateApplication(studentA, userA, app.id, { notes: "corrigido" });
    const revs = await db.healthRecordRevision.findMany({
      where: { entityType: "APPLICATION", entityId: app.id },
      orderBy: { createdAt: "asc" },
    });
    assert.deepEqual(revs.map((r) => r.action), ["CREATE", "UPDATE"]);
    assert.equal((revs[1].afterJson as { notes?: string }).notes, "corrigido");
    assert.equal((revs[1].beforeJson as { notes?: string }).notes, "ok");
  });

  it("calendário: agendada, sem confirmação e registrada, sem criar aplicação sozinha", async () => {
    const before = await db.medicationApplication.count({ where: { studentId: studentA } });
    const cal = await saude.getCalendar(studentA, addDaysToLocalDate(today, -30), addDaysToLocalDate(today, 14));
    const types = new Set(cal.events.map((e) => e.type));
    assert.ok(types.has("APPLICATION_REGISTERED"));
    assert.ok(types.has("APPLICATION_UNCONFIRMED"));
    assert.ok(types.has("APPLICATION_SCHEDULED"));
    assert.equal(await db.medicationApplication.count({ where: { studentId: studentA } }), before);
  });

  it("check-in: grava só o dia pedido, corrige com histórico e não aceita dia futuro", async () => {
    const d1 = addDaysToLocalDate(today, -1);
    const base = {
      appetite: 3,
      energy: 4,
      sleep: 3,
      wellbeing: 4,
      satiety: null,
      trainingReadiness: null,
      mealQuality: null,
      bowel: null,
      noSymptoms: true,
      symptoms: [],
      notes: null,
    } as const;
    await saude.upsertCheckIn(studentA, userA, { ...base, symptoms: [], localDate: d1 });
    await saude.upsertCheckIn(studentA, userA, { ...base, symptoms: [], localDate: today });
    await saude.upsertCheckIn(studentA, userA, { ...base, symptoms: [], localDate: today, energy: 2, noSymptoms: false });
    assert.equal((await saude.getCheckIn(studentA, d1))?.energy, 4, "dia anterior intacto");
    assert.equal((await saude.getCheckIn(studentA, today))?.energy, 2);
    const row = await db.healthDailyCheckIn.findFirstOrThrow({ where: { studentId: studentA, localDate: today } });
    assert.equal(await db.healthRecordRevision.count({ where: { entityType: "CHECKIN", entityId: row.id } }), 2);
    assert.equal(await saude.getCheckIn(studentA, addDaysToLocalDate(today, -5)), null, "ausência ≠ sem sintomas");
    await assert.rejects(
      saude.upsertCheckIn(studentA, userA, { ...base, symptoms: [], localDate: addDaysToLocalDate(today, 1) }),
      code("FUTURE_DATE"),
    );
  });

  it("sintomas: vários no mesmo dia, aviso de segurança fixo e exclusão com histórico", async () => {
    const mk = (symptomCode: "NAUSEA" | "HEADACHE", intensity: "MILD" | "SEVERE") =>
      saude.createSymptom(studentA, userA, {
        symptomCode,
        customLabel: null,
        intensity,
        localDate: today,
        localTime: "10:00",
        durationMinutes: 30,
        impactActivities: true,
        impactEating: false,
        notes: null,
      });
    const a = await mk("NAUSEA", "MILD");
    let r = await saude.listSymptoms(studentA, today, today);
    assert.equal(r.items.length, 1);
    assert.equal(r.showSafetyNotice, false);
    await mk("HEADACHE", "SEVERE");
    r = await saude.listSymptoms(studentA, today, today);
    assert.equal(r.items.length, 2);
    assert.equal(r.showSafetyNotice, true);
    await saude.deleteSymptom(studentA, userA, a.id);
    assert.equal((await saude.listSymptoms(studentA, today, today)).items.length, 1);
  });

  it("isolamento: outro aluno não lê nem altera registros alheios", async () => {
    await assert.rejects(saude.getTreatmentDetail(studentB, treatmentId), code("TREATMENT_NOT_FOUND"));
    const app = await db.medicationApplication.findFirstOrThrow({ where: { studentId: studentA, deletedAt: null } });
    await assert.rejects(saude.updateApplication(studentB, userB, app.id, { notes: "x" }), code("APPLICATION_NOT_FOUND"));
    await assert.rejects(saude.deleteApplication(studentB, userB, app.id), code("APPLICATION_NOT_FOUND"));
    await assert.rejects(
      saude.createApplication(studentB, userB, {
        treatmentId,
        localDate: today,
        localTime: null,
        doseMg: null,
        volumeMl: null,
        site: "NOT_INFORMED",
        siteNotes: null,
        lotNumber: null,
        expiresOn: null,
        notes: null,
        stock: null,
        clientMutationId: null,
      }),
      code("TREATMENT_NOT_FOUND"),
    );
    const overviewB = await saude.getOverview(studentB);
    assert.equal(overviewB.treatments.length, 0);
    assert.equal(overviewB.applicationsCount, 0);
  });

  it("equipe: nada liberado por padrão; concede, atualiza e revoga com trilha; recusa vínculo inexistente", async () => {
    const team0 = await saude.getTeam(studentA);
    const m0 = team0.members.find((m) => m.targetId === trainerId)!;
    assert.deepEqual(m0.granted, [], "padrão: nada compartilhado");
    assert.ok(m0.options.every((o) => ROLE_SHARE_OPTIONS.TRAINER.includes(o)));
    // Composição sem peso: o peso é incluído (regra já existente do módulo corporal).
    const t1 = await saude.setSharing(studentA, userA, "TRAINER", trainerId, ["COMPOSITION"]);
    assert.deepEqual(t1.members.find((m) => m.targetId === trainerId)!.granted.sort(), ["COMPOSITION", "WEIGHT"]);
    await assert.rejects(
      saude.setSharing(studentA, userA, "TRAINER", trainerId, ["MEDICATION"]),
      code("CATEGORY_NOT_ALLOWED"),
    );
    await assert.rejects(
      saude.setSharing(studentB, userB, "TRAINER", trainerId, ["TRAINING"]),
      code("PROFESSIONAL_NOT_LINKED"),
    );
    const t2 = await saude.setSharing(studentA, userA, "TRAINER", trainerId, []);
    assert.deepEqual(t2.members.find((m) => m.targetId === trainerId)!.granted, []);
    const perm = await db.healthDataPermission.findFirstOrThrow({ where: { studentId: studentA, targetId: trainerId } });
    assert.equal(perm.granted, false);
    assert.deepEqual(t2.history.map((h) => h.action).slice(0, 2), ["REVOKED", "GRANTED"]);
  });

  it("pausar e encerrar o tratamento mudam o status sem apagar registros", async () => {
    const paused = await saude.updateTreatment(studentA, userA, treatmentId, { status: "PAUSED" });
    assert.equal(paused.status, "PAUSED");
    assert.equal(paused.nextScheduled, null, "pausado não gera próxima aplicação");
    const ended = await saude.updateTreatment(studentA, userA, treatmentId, { status: "ENDED" });
    assert.equal(ended.status, "ENDED");
    assert.ok((await db.medicationApplication.count({ where: { studentId: studentA, deletedAt: null } })) >= 1);
  });

  it("ocultar o módulo não apaga registros", async () => {
    await saude.setModuleEnabled(studentA, false);
    assert.equal((await saude.getOverview(studentA)).moduleEnabled, false);
    assert.ok((await saude.getOverview(studentA)).applicationsCount >= 1);
    await saude.setModuleEnabled(studentA, true);
  });
});
