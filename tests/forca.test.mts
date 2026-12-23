import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import "dotenv/config";
import { db } from "../src/lib/db";
import { addDaysToLocalDate, formatLocalDate, getLocalDayOfWeek } from "../src/lib/timezone";
import { upsertHealthDataPermission } from "../src/modules/body-evolution/service";
import {
  decideTraining,
  findHardDays,
  isBlockedProduct,
  shortenLoad,
  type ScreeningKey,
} from "../src/modules/forca/engine";
import { buildMedicalReport } from "../src/modules/forca/report";
import {
  addEasyProtein,
  applyForcaProgram,
  confirmClearance,
  deleteApplication,
  endTreatment,
  getApplicationSchedule,
  getProForca,
  getStudentForca,
  inviteToForca,
  leaveForca,
  logApplication,
  notifyStrengthAlarms,
  startTreatment,
  submitScreening,
  submitWellness,
} from "../src/modules/forca/service";
import { getDemoTarget, seedDemo } from "../src/modules/demo/seed";
import { isAllowedPushEndpoint, savePushSubscription } from "../src/modules/push/service";
import { runNotificationTick } from "../src/modules/push/tick";
import type { RaioXViewer } from "../src/modules/raio-x/service";
import { startOrResumeStudentSession } from "../src/modules/student/service";

const NO: Record<ScreeningKey, boolean> = {
  heartSymptoms: false,
  chronicDisease: false,
  lowSugarMedication: false,
  pregnancyOrInjury: false,
  eatingDisorder: false,
};
const start = async (studentId: string, dayId: string) => {
  const { userId } = await db.studentProfile.findUniqueOrThrow({ where: { id: studentId } });
  return startOrResumeStudentSession({ studentId, actorUserId: userId, dayId });
};
const code = (expected: string) => (error: unknown) => (error as { code?: string }).code === expected;

describe("Força — regras puras", () => {
  it("sinal de alerta vence tudo; sintoma forte descansa; leve encurta", () => {
    const d = (feeling: "GOOD" | "SO_SO" | "BAD", symptoms: never[] | string[], redFlags: string[] = []) =>
      decideTraining({ feeling, symptoms, redFlags } as Parameters<typeof decideTraining>[0]);
    assert.equal(d("GOOD", []), "NORMAL");
    assert.equal(d("GOOD", ["MILD_NAUSEA"]), "SHORT");
    assert.equal(d("SO_SO", []), "SHORT");
    assert.equal(d("GOOD", ["DIZZINESS"]), "REST");
    assert.equal(d("BAD", []), "REST");
    assert.equal(d("GOOD", [], ["CHEST_PAIN"]), "EMERGENCY");
  });

  it("carga curta arredonda para baixo e bloqueia produto irregular", () => {
    assert.equal(shortenLoad(62.5), 56);
    assert.equal(shortenLoad(null), null);
    for (const name of ["Retatrutida", "tirzepatida manipulada", "T36", "Lipoless"]) {
      assert.equal(isBlockedProduct(name), true, name);
    }
    for (const name of ["Mounjaro", "Ozempic", "Wegovy", "Saxenda"]) {
      assert.equal(isBlockedProduct(name), false, name);
    }
  });

  it("acha dias difíceis só com repetição suficiente", () => {
    const apps = ["2026-11-02", "2026-11-09", "2026-11-16"];
    const wellness = apps.map((a) => ({ date: addDaysToLocalDate(a, 1), decision: "REST" }));
    assert.deepEqual(findHardDays(apps, wellness), [1]);
    assert.deepEqual(findHardDays(apps.slice(0, 2), wellness.slice(0, 2)), []);
  });

  it("agenda: próxima data e aplicação não registrada", () => {
    const t = { frequency: "WEEKLY", dayOfWeek: 1, startedOn: "2026-12-01" }; // segunda
    assert.deepEqual(getApplicationSchedule(t, ["2026-12-14"], "2026-12-16"), {
      nextDate: "2026-12-21",
      missedDate: null,
    });
    assert.equal(getApplicationSchedule(t, [], "2026-12-16").missedDate, "2026-12-14");
    assert.equal(getApplicationSchedule(t, ["2026-12-15"], "2026-12-16").missedDate, null);
    assert.equal(getApplicationSchedule(t, ["2026-12-14"], "2026-12-14").nextDate, "2026-12-21");
    assert.equal(getApplicationSchedule({ ...t, startedOn: "2026-12-16" }, [], "2026-12-16").missedDate, null);
  });

  it("aplicação fora do dia: não sugere outra data perto", () => {
    const t = { frequency: "WEEKLY", dayOfWeek: 4, startedOn: "2026-11-01" }; // quinta
    assert.equal(getApplicationSchedule(t, ["2026-12-22"], "2026-12-22").nextDate, null);
    assert.equal(getApplicationSchedule(t, ["2026-12-22"], "2026-12-24").nextDate, null);
    assert.equal(getApplicationSchedule(t, ["2026-12-18"], "2026-12-22").nextDate, "2026-12-24");
    assert.equal(getApplicationSchedule(t, ["2026-12-22"], "2026-12-25").missedDate, null);
  });

  it("aviso só vai para serviços de push conhecidos", () => {
    assert.equal(isAllowedPushEndpoint("https://fcm.googleapis.com/fcm/send/x"), true);
    assert.equal(isAllowedPushEndpoint("https://web.push.apple.com/x"), true);
    for (const bad of [
      "http://fcm.googleapis.com/x",
      "https://fcm.googleapis.com.evil.com/x",
      "https://localhost/x",
      "https://fcm.googleapis.com:8443/x",
      "x",
    ]) {
      assert.equal(isAllowedPushEndpoint(bad), false, bad);
    }
  });
});

describe("Força — com banco", () => {
  let trainer: RaioXViewer;
  let nutri: RaioXViewer;
  const student: Record<string, { id: string; userId: string; dayId: string }> = {};
  const today = formatLocalDate(new Date());

  before(async () => {
    const demo = await seedDemo();
    trainer = demo.trainer;
    const link = await db.nutritionistPatient.findFirstOrThrow({
      where: { studentId: demo.students[0].id },
      include: { nutritionist: true },
    });
    nutri = { role: "NUTRITIONIST", professionalId: link.nutritionistId, userId: link.nutritionist.userId };
    for (const [i, key] of ["marina", "joao", "ana", "camila"].entries()) {
      const id = demo.students[i].id;
      const profile = await db.studentProfile.findUniqueOrThrow({ where: { id } });
      const day = await db.workoutDay.findFirstOrThrow({ where: { plan: { studentId: id } } });
      student[key] = { id, userId: profile.userId, dayId: day.id };
    }
  });
  after(async () => {
    await db.user.deleteMany({ where: { email: { endsWith: "@raiox.dev" } } });
    await db.$disconnect();
  });

  it("menor de idade não entra; quem precisa de liberação não treina até o profissional confirmar", async () => {
    const { id, userId, dayId } = student.ana;
    await assert.rejects(submitScreening(id, userId, { isAdult: false, answers: NO }));
    assert.equal((await getStudentForca(id)).enrollment, null);
    await submitScreening(id, userId, { isAdult: true, answers: { ...NO, eatingDisorder: true } });
    const own = await getStudentForca(id);
    assert.deepEqual(own.enrollment, { needsClearance: true, hideNumbers: true });
    await submitWellness(id, { feeling: "GOOD", symptoms: [], redFlags: [] });
    await assert.rejects(start(id, dayId), code("CLEARANCE_REQUIRED"));

    const pro = await getProForca(trainer, id);
    assert.equal(pro.needsClearance, true);
    assert.ok(!JSON.stringify(pro).includes("eatingDisorder"), "resposta da triagem não chega ao personal");
    await confirmClearance(trainer, id);
    await start(id, dayId);
  });

  it("treino depende da resposta do dia: descanso bloqueia, mais ou menos encurta", async () => {
    const { id, dayId } = student.marina;
    await assert.rejects(start(id, dayId), code("READINESS_REQUIRED"));
    await submitWellness(id, { feeling: "GOOD", symptoms: ["VOMITING"], redFlags: [] });
    await assert.rejects(start(id, dayId), code("TRAINING_NOT_ADVISED"));
    for (const userId of [trainer.userId, nutri.userId]) {
      const notice = await db.notification.findFirstOrThrow({
        where: { userId, type: "CARE_TEAM_NOTICE" },
        orderBy: { createdAt: "desc" },
      });
      assert.doesNotMatch(`${notice.title} ${notice.body}`, /v[oô]mito|enjoo/i);
    }

    await submitWellness(id, { feeling: "SO_SO", symptoms: [], redFlags: [] });
    await start(id, dayId);
    const session = await db.workoutSession.findFirstOrThrow({
      where: { studentId: id, status: "IN_PROGRESS" },
      include: { exercises: true },
    });
    assert.equal(session.sessionMode, "SHORT");
    assert.equal(session.exercises.length, 2);
    assert.ok(session.exercises.every((e) => e.prescribedSets <= 2));
  });

  it("fora do módulo nada muda, e sair devolve o treino normal", async () => {
    const { id, userId, dayId } = student.joao;
    await start(id, dayId);
    const session = await db.workoutSession.findFirstOrThrow({ where: { studentId: id, status: "IN_PROGRESS" } });
    assert.equal(session.sessionMode, "NORMAL");
    await db.workoutSession.delete({ where: { id: session.id } });
    await submitScreening(id, userId, { isAdult: true, answers: NO });
    await assert.rejects(start(id, dayId), code("READINESS_REQUIRED"));
    await leaveForca(id);
    await start(id, dayId);
  });

  it("sinal de alerta vale o dia todo, mesmo respondendo de novo ou saindo", async () => {
    const { id, dayId } = student.ana;
    await db.workoutSession.deleteMany({ where: { studentId: id, status: "IN_PROGRESS" } });
    await submitWellness(id, { feeling: "GOOD", symptoms: [], redFlags: ["CHEST_PAIN"] });
    const good = { feeling: "GOOD" as const, symptoms: [], redFlags: [] };
    await assert.rejects(submitWellness(id, good), code("TRAINING_NOT_ADVISED"));
    await assert.rejects(start(id, dayId), code("TRAINING_NOT_ADVISED"));
    await leaveForca(id);
    await assert.rejects(start(id, dayId), code("TRAINING_NOT_ADVISED"));
  });

  it("personal só vê sintomas e medicamento autorizados; estranho não vê nada", async () => {
    const { id } = student.marina;
    const open = await getProForca(trainer, id);
    assert.match(open.hardDays ?? "", /1|2/);
    assert.ok(open.treatment && !JSON.stringify(open.treatment).includes("Conforme a receita"));
    await upsertHealthDataPermission(id, {
      targetType: "TRAINER",
      targetId: trainer.professionalId,
      granted: true,
      allowedCategories: ["WEIGHT"],
    });
    const closed = await getProForca(trainer, id);
    assert.equal(closed.medicationShared, false);
    assert.equal(closed.treatment, null);
    assert.equal(closed.hardDays, null);
    assert.equal(closed.weekly, null);
    assert.ok(!JSON.stringify(closed).includes("Medicamento semanal"));

    const stranger: RaioXViewer = { role: "TRAINER", professionalId: "outro", userId: trainer.userId };
    await assert.rejects(getProForca(stranger, id));
    await assert.rejects(confirmClearance(stranger, id));
    await assert.rejects(inviteToForca(stranger, id));
    await assert.rejects(addEasyProtein(trainer, id, { name: "Iogurte", portion: "1 pote", proteinGrams: 8 }));
    await assert.rejects(applyForcaProgram(nutri, id, "START"));
  });

  it("modelo de treino entra como rascunho e a ficha publicada continua", async () => {
    const { id } = student.camila;
    await submitScreening(id, student.camila.userId, { isAdult: true, answers: NO });
    for (const key of ["START", "MAINTAIN", "HOME"] as const) {
      const { planId } = await applyForcaProgram(trainer, id, key);
      const plan = await db.workoutPlan.findUniqueOrThrow({
        where: { id: planId },
        include: { days: { include: { exercises: true } } },
      });
      assert.equal(plan.publishedAt, null, key);
      assert.ok(plan.days.length > 0 && plan.days.every((d) => d.exercises.length > 0), key);
    }
    assert.ok(await db.workoutPlan.findFirst({ where: { studentId: id, publishedAt: { not: null } } }));
  });

  it("aplicações: receita obrigatória, sem duplicar envio, aviso de duplicidade e dono certo", async () => {
    const { id, userId } = student.camila;
    const base = {
      productName: "Mounjaro",
      doseLabel: "da receita",
      frequency: "WEEKLY" as const,
      dayOfWeek: getLocalDayOfWeek(today),
      reminderTime: "09:00",
      prescriber: null,
      nextVisitDate: null,
      hasPrescription: true,
    };
    await assert.rejects(startTreatment(id, userId, { ...base, hasPrescription: false }), code("PRESCRIPTION_REQUIRED"));
    await assert.rejects(startTreatment(id, userId, { ...base, productName: "Retatrutida" }), code("PRODUCT_NOT_ALLOWED"));
    await startTreatment(id, userId, base);
    assert.equal(await db.routineReminder.count({ where: { studentId: id, activityType: "MEDICATION" } }), 1);

    const log = { localDate: today, localTime: "09:00", site: "THIGH_LEFT" as const, notes: null, clientMutationId: "mutation-forca-1" };
    assert.equal((await logApplication(id, log)).warning, null);
    await logApplication(id, log);
    assert.equal(await db.medicationApplication.count({ where: { studentId: id } }), 1);
    const again = await logApplication(id, { ...log, clientMutationId: "mutation-forca-2" });
    assert.match(again.warning ?? "", /médico ou farmacêutico/);
    await assert.rejects(logApplication(id, { ...log, localDate: addDaysToLocalDate(today, 1), clientMutationId: null }), code("INVALID_DATE"));

    const [first] = (await getStudentForca(id)).applications;
    await deleteApplication(student.marina.id, first.id).catch(() => {});
    assert.equal((await getStudentForca(id)).applications.length, 2);
    await deleteApplication(id, first.id);
    assert.equal((await getStudentForca(id)).applications.length, 1);
    await endTreatment(id);
    assert.equal(await db.routineReminder.count({ where: { studentId: id, activityType: "MEDICATION" } }), 0);
  });

  it("lembrete dispara com o app fechado, uma vez só, sem citar o medicamento", async () => {
    const { id, userId } = student.joao;
    await submitScreening(id, userId, { isAdult: true, answers: NO });
    await startTreatment(id, userId, {
      productName: "Ozempic",
      doseLabel: "0,25 mg",
      frequency: "WEEKLY",
      dayOfWeek: getLocalDayOfWeek(today),
      reminderTime: "12:00",
      prescriber: null,
      nextVisitDate: null,
      hasPrescription: true,
    });
    const now = new Date();
    await db.routineReminder.updateMany({
      where: { studentId: id, activityType: "MEDICATION" },
      data: { nextTriggerAt: new Date(now.getTime() - 60_000) },
    });
    await db.notificationPreference.upsert({
      where: { userId },
      create: { userId, quietHoursEnabled: false },
      update: { quietHoursEnabled: false },
    });
    await runNotificationTick(now);
    await runNotificationTick(now);
    const reminders = () => db.notification.findMany({ where: { userId, type: "MEDICATION_REMINDER" } });
    const sent = await reminders();
    assert.equal(sent.length, 1);
    assert.doesNotMatch(`${sent[0].title} ${sent[0].body}`, /ozempic|mg|dose/i);

    // Aplicou há 2 dias: o lembrete de hoje não pode disparar.
    await db.notification.deleteMany({ where: { userId } });
    await logApplication(id, {
      localDate: addDaysToLocalDate(today, -2),
      localTime: null,
      site: "THIGH_LEFT",
      notes: null,
      clientMutationId: null,
    });
    await db.routineReminder.updateMany({
      where: { studentId: id, activityType: "MEDICATION" },
      data: { nextTriggerAt: new Date(now.getTime() - 30_000), lastTriggeredAt: null },
    });
    await runNotificationTick(now);
    assert.equal((await reminders()).length, 0);
  });

  it("alarme de força avisa quem pode ver, sem repetir", async () => {
    const { id } = student.marina;
    await upsertHealthDataPermission(id, {
      targetType: "TRAINER",
      targetId: trainer.professionalId,
      granted: true,
      allowedCategories: ["WEIGHT", "NUTRITION", "SLEEP"],
    });
    await notifyStrengthAlarms(new Date(), true);
    await notifyStrengthAlarms(new Date(), true);
    for (const userId of [trainer.userId, nutri.userId]) {
      const alarms = await db.notification.findMany({ where: { userId, type: "STRENGTH_ALERT" } });
      assert.equal(alarms.filter((a) => a.title.includes("Marina")).length, 1);
      assert.equal(alarms.filter((a) => a.title.includes("João")).length, 0);
    }
  });

  it("relatório para o médico sai em PDF; sem chaves o push recusa com aviso claro", async () => {
    const pdf = await buildMedicalReport(student.marina.id);
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
    assert.ok(pdf.length > 2000);
    const saved = process.env.VAPID_PRIVATE_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    await assert.rejects(
      savePushSubscription(student.marina.userId, {
        endpoint: "https://fcm.googleapis.com/x",
        p256dh: "a",
        auth: "b",
        userAgent: null,
      }),
      code("PUSH_NOT_CONFIGURED"),
    );
    if (saved) process.env.VAPID_PRIVATE_KEY = saved;
    assert.ok((await getDemoTarget("aluna")).userId);
  });
});
