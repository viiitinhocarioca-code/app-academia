import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import "dotenv/config";
import { db } from "../src/lib/db";
import { addDaysToLocalDate, formatLocalDate } from "../src/lib/timezone";
import { upsertHealthDataPermission } from "../src/modules/body-evolution/service";
import type { HealthDataCategory } from "../src/modules/body-evolution/access";
import {
  evaluateProtein,
  evaluateRunning,
  evaluateSleep,
  evaluateStrength,
  evaluateStrengthFollowUp,
  evaluateWeight,
  type StrengthSession,
} from "../src/modules/raio-x/engine";
import {
  getRaioX,
  notifyOtherProfessional,
  requestRaioXAccess,
  resolveRaioXRule,
  updateRaioXGoals,
  type RaioXDTO,
  type RaioXViewer,
} from "../src/modules/raio-x/service";
import { getStudentCheckInsForTrainer } from "../src/modules/routine/service";

const START = "2026-12-01";
const strength = (date: string, a: [number, number], b: [number, number]): StrengthSession => ({
  date,
  exercises: [
    { key: "a", name: "Agachamento", sets: [{ loadKg: a[0], reps: a[1] }] },
    { key: "b", name: "Supino", sets: [{ loadKg: b[0], reps: b[1] }] },
  ],
});
const day = (proteinGrams: number, loggedMeals = 4, complete = true) => ({
  loggedMeals,
  plannedMeals: 4,
  complete,
  proteinGrams,
});

describe("Raio-X — regras puras", () => {
  it("força: alerta só com 2+ exercícios caindo 5%, e repetições a mais compensam carga menor", () => {
    const before = [strength("2026-11-10", [100, 8], [60, 8]), strength("2026-11-17", [100, 8], [60, 8])];
    const drop = [strength("2026-12-05", [90, 8], [54, 8]), strength("2026-12-10", [90, 8], [54, 8])];
    assert.equal(evaluateStrength([...before, ...drop], START).status, "ALERT");
    const one = [strength("2026-12-05", [90, 8], [60, 8]), strength("2026-12-10", [90, 8], [60, 8])];
    assert.equal(evaluateStrength([...before, ...one], START).status, "OK");
    const moreReps = [strength("2026-12-05", [92, 12], [55, 12]), strength("2026-12-10", [92, 12], [55, 12])];
    assert.equal(evaluateStrength([...before, ...moreReps], START).status, "OK");
    assert.equal(evaluateStrength(before, START).status, "INSUFFICIENT");
  });

  it("proteína: ignora dia incompleto, exige meta e 7 dias", () => {
    const bad = Array.from({ length: 5 }, () => day(60));
    const good = Array.from({ length: 5 }, () => day(120));
    assert.equal(evaluateProtein({ targetGrams: 120, days: [...bad, ...good] }).status, "ALERT");
    assert.equal(evaluateProtein({ targetGrams: 120, days: [...bad.slice(1), ...good] }).status, "OK");
    assert.equal(evaluateProtein({ targetGrams: null, days: bad }).status, "INSUFFICIENT");
    const partial = Array.from({ length: 20 }, () => day(20, 1));
    assert.equal(evaluateProtein({ targetGrams: 120, days: partial }).status, "INSUFFICIENT");
    const unknown = Array.from({ length: 20 }, () => day(20, 4, false));
    assert.equal(evaluateProtein({ targetGrams: 120, days: unknown }).status, "INSUFFICIENT");
  });

  it("corrida, sono e peso: limites e dados insuficientes", () => {
    const prev = [{ date: "2026-11-10", distanceKm: 10 }, { date: "2026-11-20", distanceKm: 10 }];
    assert.equal(evaluateRunning([...prev, { date: START, distanceKm: 26 }], START).status, "ALERT");
    assert.equal(evaluateRunning([...prev, { date: START, distanceKm: 25 }], START).status, "OK");
    assert.equal(evaluateRunning([{ date: START, distanceKm: 26 }], START).status, "INSUFFICIENT");
    assert.equal(evaluateSleep(Array(7).fill(5.5)).status, "ALERT");
    assert.equal(evaluateSleep(Array(7).fill(6)).status, "OK");
    assert.equal(evaluateSleep(Array(6).fill(4)).status, "INSUFFICIENT");
    const w = (kg: number[]) => kg.map((weightKg, i) => ({ date: addDaysToLocalDate(START, i * 7), weightKg }));
    assert.equal(evaluateWeight({ maxWeeklyLossPct: 1, readings: w([80, 78.5, 77]) }).status, "ALERT");
    assert.equal(evaluateWeight({ maxWeeklyLossPct: 1, readings: w([80, 79.6, 79.2]) }).status, "OK");
    assert.equal(evaluateWeight({ maxWeeklyLossPct: null, readings: w([80, 78, 76]) }).status, "INSUFFICIENT");
    assert.equal(evaluateWeight({ maxWeeklyLossPct: 1, readings: w([80, 76]) }).status, "INSUFFICIENT");
  });
});

describe("Raio-X — resultado do ajuste", () => {
  const before = [strength("2026-11-10", [90, 8], [54, 8]), strength("2026-11-17", [90, 8], [54, 8])];
  it("espera 14 dias, exige treinos e classifica subida, estabilidade e queda", () => {
    const run = (after: StrengthSession[], today = "2026-12-29") =>
      evaluateStrengthFollowUp([...before, ...after], START, today);
    assert.equal(run([], "2026-12-10").status, "WAITING");
    assert.match(run([], "2026-12-10").detail, /5 dias/);
    assert.equal(run([strength("2026-12-05", [90, 8], [54, 8])]).status, "INSUFFICIENT");
    const up = run([strength("2026-12-05", [90, 8], [54, 8]), strength("2026-12-19", [99, 8], [59.4, 8]), strength("2026-12-26", [99, 8], [59.4, 8])]);
    assert.equal(up.status, "IMPROVED");
    assert.match(up.detail, /subiu 10% em 4 semanas/);
    assert.deepEqual(up.weeks.map((w) => w.week), [-3, -2, 0, 2, 3]);
    assert.equal(run([strength("2026-12-19", [91, 8], [54, 8]), strength("2026-12-26", [91, 8], [54, 8])]).status, "STABLE");
    assert.equal(run([strength("2026-12-19", [81, 8], [48, 8]), strength("2026-12-26", [81, 8], [48, 8])]).status, "DECLINED");
  });
});

describe("Raio-X — banco, permissões e ações", () => {
  const stamp = `rx${Date.now()}`;
  const userIds: string[] = [];
  let sid = "";
  let studentUserId = "";
  let trainer: RaioXViewer;
  let nutri: RaioXViewer;
  let stranger: RaioXViewer;
  const today = formatLocalDate(new Date());
  const ago = (n: number) => addDaysToLocalDate(today, -n);
  const at = (n: number) => new Date(Date.parse(`${ago(n)}T15:00:00Z`));
  const status = (d: RaioXDTO) => Object.fromEntries(d.rules.map((r) => [r.key, r.status]));

  async function pro(role: "TRAINER" | "NUTRITIONIST", key: string): Promise<RaioXViewer> {
    const u = await db.user.create({
      data: {
        name: key, email: `${key}-${stamp}@test.dev`, passwordHash: "x", role,
        ...(role === "TRAINER"
          ? { trainerProfile: { create: { approvalStatus: "APPROVED" as const } } }
          : { nutritionistProfile: { create: { approvalStatus: "APPROVED" as const } } }),
      },
      include: { trainerProfile: true, nutritionistProfile: true },
    });
    userIds.push(u.id);
    return { role, userId: u.id, professionalId: (u.trainerProfile ?? u.nutritionistProfile)!.id };
  }
  const share = (v: RaioXViewer, allowedCategories: HealthDataCategory[]) =>
    upsertHealthDataPermission(sid, {
      targetType: v.role, targetId: v.professionalId,
      granted: allowedCategories.length > 0, allowedCategories,
    });

  before(async () => {
    const s = await db.user.create({
      data: { name: "Marina", email: `m-${stamp}@test.dev`, passwordHash: "x", role: "STUDENT", studentProfile: { create: {} } },
      include: { studentProfile: true },
    });
    userIds.push(s.id);
    studentUserId = s.id;
    sid = s.studentProfile!.id;
    trainer = await pro("TRAINER", "Rafael");
    nutri = await pro("NUTRITIONIST", "Bia");
    stranger = await pro("TRAINER", "Estranho");
    await db.trainerStudent.create({ data: { trainerId: trainer.professionalId, studentId: sid } });
    await db.nutritionistPatient.create({ data: { nutritionistId: nutri.professionalId, studentId: sid } });
    for (const [n, k] of [[50, 100], [42, 100], [20, 88], [10, 88]]) {
      await db.workoutSession.create({
        data: {
          trainerId: trainer.professionalId, studentId: sid, planVersion: 1, prescriptionSnapshot: {},
          status: "COMPLETED", startedAt: at(n),
          exercises: {
            create: ["Agachamento", "Supino"].map((name, i) => ({
              exerciseNameSnapshot: name, muscleGroupSnapshot: "x", equipmentSnapshot: "Barra", orderIndex: i,
              prescribedSets: 1, prescribedReps: "8", prescribedRestSeconds: 60,
              sets: { create: { setNumber: 1, reps: 8, loadKg: k } },
            })),
          },
        },
      });
    }
    for (const [n, km] of [[45, 5], [40, 5], [12, 8], [6, 8]]) {
      await db.runningSession.create({
        data: { trainerId: trainer.professionalId, studentId: sid, localDate: ago(n), environment: "STREET", status: "COMPLETED", distanceKm: km, startedAt: at(n) },
      });
    }
    const plan = await db.mealPlan.create({
      data: {
        nutritionistId: nutri.professionalId, studentId: sid, name: "P", status: "PUBLISHED", publishedAt: new Date(),
        targetsJson: { energyKcal: 1800 },
        meals: { create: ["BREAKFAST", "LUNCH", "DINNER"].map((slotType) => ({ slotType: slotType as "LUNCH", title: slotType })) },
      },
    });
    for (let n = 1; n <= 8; n++) {
      for (let m = 0; m < 3; m++) {
        await db.mealLog.create({
          data: { studentId: sid, mealPlanId: plan.id, mealTitleSnapshot: `r${m}`, localDate: ago(n), status: "COMPLETED", consumedTotalsJson: { grams: 100, proteinGrams: 20, hasCompleteComposition: true } },
        });
      }
      await db.dailyCheckIn.create({
        data: { studentId: sid, localDate: ago(n), mood: 3, energyLevel: 3, sleepQuality: 2, sleepHours: 5, fatigueLevel: 3, muscleRecovery: 3, motivationLevel: 3 },
      });
    }
    for (const [n, kg] of [[24, 80], [14, 78], [2, 75.5]]) {
      await db.bodyAssessment.create({
        data: { studentId: sid, measuredAt: at(n), localDate: ago(n), weightKg: kg, sourceType: "MANUAL_SIMPLE" },
      });
    }
  });
  after(async () => {
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  });

  it("sem autorização cada um vê só o próprio trabalho; estranho leva 403", async () => {
    const t = await getRaioX(trainer, sid);
    assert.deepEqual(status(t), { STRENGTH: "ALERT", PROTEIN: "NOT_SHARED", RUNNING: "ALERT", SLEEP: "NOT_SHARED", WEIGHT: "NOT_SHARED" });
    assert.equal(t.goals, null);
    const n = await getRaioX(nutri, sid);
    assert.deepEqual(status(n), { STRENGTH: "NOT_SHARED", PROTEIN: "INSUFFICIENT", RUNNING: "NOT_SHARED", SLEEP: "NOT_SHARED", WEIGHT: "NOT_SHARED" });
    await assert.rejects(() => getRaioX(stranger, sid), (e: { status?: number }) => e.status === 403);
    await assert.rejects(() => requestRaioXAccess(stranger, sid), (e: { status?: number }) => e.status === 403);
    assert.equal(t.followUps.length, 0);
    const [ci] = await getStudentCheckInsForTrainer(trainer.professionalId, sid, trainer.userId);
    assert.equal(ci.sleepHours, null);
    assert.equal(ci.sleepQuality, null);
  });

  it("nutricionista define metas sem apagar as outras; personal não pode", async () => {
    await assert.rejects(() => updateRaioXGoals(trainer, sid, { proteinGrams: 100, maxWeeklyLossPct: 1 }));
    await updateRaioXGoals(nutri, sid, { proteinGrams: 110, maxWeeklyLossPct: 1 });
    const plan = await db.mealPlan.findFirstOrThrow({ where: { studentId: sid } });
    assert.deepEqual(plan.targetsJson, { energyKcal: 1800, proteinGrams: 110, maxWeeklyLossPct: 1 });
    const n = await getRaioX(nutri, sid);
    assert.equal(status(n).PROTEIN, "ALERT");
    assert.equal(n.goals?.proteinGrams, 110);
  });

  it("com autorização cruza tudo e resume as possíveis causas", async () => {
    await share(trainer, ["WEIGHT", "NUTRITION", "SLEEP"]);
    const t = await getRaioX(trainer, sid);
    assert.ok(t.rules.every((r) => r.status === "ALERT"), JSON.stringify(t.rules));
    assert.match(t.summary, /^A força caiu\. Possíveis causas: proteína abaixo da meta, .* e perda de peso rápida\.$/);
    const [ci] = await getStudentCheckInsForTrainer(trainer.professionalId, sid, trainer.userId);
    assert.equal(ci.sleepHours, 5);
    await share(trainer, ["SLEEP"]);
    assert.equal(status(await getRaioX(trainer, sid)).WEIGHT, "NOT_SHARED");
    await share(trainer, ["WEIGHT", "NUTRITION", "SLEEP"]);
  });

  it("ajustar, avisar e pedir acesso: registra, não repete e não vaza números", async () => {
    await resolveRaioXRule(trainer, sid, "STRENGTH", "ADJUSTED");
    const t = await getRaioX(trainer, sid);
    assert.equal(status(t).STRENGTH, "HANDLED");
    assert.deepEqual(t.followUps.map((f) => [f.status, f.adjustments]), [
      ["WAITING", [{ title: "Força", byRole: "TRAINER" }]],
    ]);
    // Sem acesso aos treinos, o nutricionista não recebe o acompanhamento da força.
    assert.equal((await getRaioX(nutri, sid)).followUps.length, 0);
    await share(nutri, ["TRAINING"]);
    const n = await getRaioX(nutri, sid);
    const s = n.rules.find((r) => r.key === "STRENGTH")!;
    assert.equal(s.status, "ALERT");
    assert.equal(s.lastAction?.byRole, "TRAINER");

    await notifyOtherProfessional(trainer, sid, "PROTEIN");
    await notifyOtherProfessional(trainer, sid, "PROTEIN");
    const sent = await db.notification.findMany({ where: { userId: nutri.userId } });
    assert.equal(sent.length, 1);
    assert.doesNotMatch(sent[0].body, /\d/);
    await assert.rejects(() => notifyOtherProfessional(nutri, sid, "WEIGHT"), (e: { status?: number }) => e.status === 409);

    assert.equal((await requestRaioXAccess(nutri, sid)).sent, true);
    assert.equal((await requestRaioXAccess(nutri, sid)).sent, false);
    assert.equal(await db.notification.count({ where: { userId: studentUserId } }), 1);
  });
});
