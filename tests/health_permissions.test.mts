import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import "dotenv/config";
import { db } from "../src/lib/db";
import {
  buildBodyEvolutionReport,
  createBodyAssessment,
  getBodyAssessmentDetail,
  getBodyEvolutionForNutritionist,
  getBodyEvolutionForTrainer,
  getHealthDataPermissions,
  updateBodyAssessment,
  upsertHealthDataPermission,
} from "../src/modules/body-evolution/service";
import { getNutritionistPatientDetail } from "../src/modules/nutrition/service";
import {
  getTrainerStudentComprehensive,
  listTrainerStudentsFull,
  updateTrainerStudentAndLink,
} from "../src/modules/trainer/service";

const stamp = `hp${Date.now()}`;
const userIds: string[] = [];

async function makeUser(key: string, role: "STUDENT" | "TRAINER" | "NUTRITIONIST") {
  const user = await db.user.create({
    data: {
      name: `${key} ${stamp}`,
      email: `${key}-${stamp}@test.dev`,
      passwordHash: "x",
      role,
      ...(role === "STUDENT" ? { studentProfile: { create: {} } } : {}),
      ...(role === "TRAINER"
        ? { trainerProfile: { create: { approvalStatus: "APPROVED" as const } } }
        : {}),
      ...(role === "NUTRITIONIST"
        ? { nutritionistProfile: { create: { approvalStatus: "APPROVED" as const } } }
        : {}),
    },
    include: { studentProfile: true, trainerProfile: true, nutritionistProfile: true },
  });
  userIds.push(user.id);
  return {
    id: user.id,
    role,
    email: user.email,
    name: user.name,
    isActive: true,
    trainerId: user.trainerProfile?.id ?? null,
    studentId: user.studentProfile?.id ?? null,
    nutritionistId: user.nutritionistProfile?.id ?? null,
  };
}

type Actor = Awaited<ReturnType<typeof makeUser>>;
const is403 = (err: { status?: number }) => err.status === 403;

describe("Permissões de saúde — bloqueado por padrão e por categoria", () => {
  let student: Actor;
  let trainer: Actor;
  let nutri: Actor;
  let strangerTrainer: Actor;
  let sid: string;
  let assessmentId: string;

  const grantTrainer = (granted: boolean, allowedCategories?: ("WEIGHT" | "COMPOSITION")[]) =>
    upsertHealthDataPermission(sid, {
      targetType: "TRAINER",
      targetId: trainer.trainerId!,
      granted,
      allowedCategories,
    });

  before(async () => {
    student = await makeUser("aluno", "STUDENT");
    trainer = await makeUser("personal", "TRAINER");
    nutri = await makeUser("nutri", "NUTRITIONIST");
    strangerTrainer = await makeUser("estranho", "TRAINER");
    sid = student.studentId!;
    await db.trainerStudent.create({ data: { trainerId: trainer.trainerId!, studentId: sid } });
    await db.nutritionistPatient.create({
      data: { nutritionistId: nutri.nutritionistId!, studentId: sid },
    });
    await db.physicalAssessment.create({
      data: {
        trainerId: trainer.trainerId!,
        studentId: sid,
        assessmentDate: "2026-12-01",
        weightKg: 81,
        status: "PUBLISHED",
      },
    });
    const created = await createBodyAssessment(student, sid, {
      weightKg: 80,
      heightCm: 170,
      measuredAt: "2026-12-10T11:00:00.000Z",
      measurements: [{ metricCode: "body_fat_pct", value: 25, unit: "%", origin: "ESTIMATED" }],
    });
    assessmentId = created.assessment.id;
    await createBodyAssessment(student, sid, {
      weightKg: 78,
      heightCm: 170,
      measuredAt: "2026-12-17T11:00:00.000Z",
      measurements: [{ metricCode: "body_fat_pct", value: 24, unit: "%", origin: "ESTIMATED" }],
    });
  });

  after(async () => {
    await db.user.deleteMany({ where: { id: { in: userIds } } });
    await db.$disconnect();
  });

  it("1. sem autorização, personal e nutricionista não veem dados corporais", async () => {
    const perms = await getHealthDataPermissions(sid);
    assert.equal(perms.length, 2);
    assert.ok(perms.every((p) => p.granted === false && p.allowedCategories.length === 0));
    await assert.rejects(() => getBodyEvolutionForTrainer(trainer, trainer.trainerId!, sid), is403);
    await assert.rejects(
      () => getBodyEvolutionForNutritionist(nutri, nutri.nutritionistId!, sid),
      is403,
    );
    await assert.rejects(() => getBodyAssessmentDetail(trainer, assessmentId), is403);
    await assert.rejects(() => buildBodyEvolutionReport(trainer, sid), is403);
  });

  it("2. o peso também não vaza pelo cadastro do aluno, e salvar o cadastro não apaga o peso", async () => {
    const detail = await getTrainerStudentComprehensive({
      trainerId: trainer.trainerId!,
      studentId: sid,
      actorUserId: trainer.id,
    });
    assert.equal(detail.student.weightKg, null);
    const list = await listTrainerStudentsFull({ trainerId: trainer.trainerId! });
    assert.equal(list[0].student.weightKg, null);
    const patient = await getNutritionistPatientDetail(nutri.nutritionistId!, sid, nutri.id);
    assert.equal(patient.student.weightKg, null);
    assert.equal(patient.bodyAssessments.length, 0);

    const saved = await updateTrainerStudentAndLink({
      trainerId: trainer.trainerId!,
      studentId: sid,
      actorUserId: trainer.id,
      goal: "Força",
      weightKg: null,
    });
    assert.equal(saved.profile.weightKg, null);
    assert.equal(saved.profile.goal, "Força");
    const row = await db.studentProfile.findUniqueOrThrow({ where: { id: sid } });
    assert.equal(row.weightKg, 78);
  });

  it("3. profissional não edita medição de aluno sem vínculo nem sem autorização", async () => {
    await assert.rejects(
      () => updateBodyAssessment(strangerTrainer, assessmentId, { notes: "x" }),
      is403,
    );
    await assert.rejects(() => updateBodyAssessment(trainer, assessmentId, { notes: "x" }), is403);
  });

  it("4. só peso: libera o peso e esconde composição e dados internos do aluno", async () => {
    await grantTrainer(true, ["WEIGHT"]);
    const view = await getBodyEvolutionForTrainer(trainer, trainer.trainerId!, sid);
    assert.equal(view.summary.currentWeightKg, 78);
    assert.ok(view.assessments.every((a) => a.measurements.length === 0));
    assert.equal(view.latestAssessment?.measurements.length, 0);
    assert.ok(view.history.every((h) => h.metricsCount === 0));
    assert.equal(view.permissions.length, 0);
    assert.equal(view.devices.length, 0);
    const detail = await getBodyAssessmentDetail(trainer, assessmentId);
    assert.equal(detail.assessment.measurements.length, 0);
    const report = await buildBodyEvolutionReport(trainer, sid);
    assert.ok(!JSON.stringify(report.json).includes("body_fat_pct"));
    // Editar sem ver a composição não pode devolvê-la nem apagá-la
    const edited = await updateBodyAssessment(trainer, assessmentId, { notes: "ok", measurements: [] });
    assert.equal(edited.measurements.length, 0);
    const kept = await db.bodyMeasurement.count({ where: { assessmentId } });
    assert.ok(kept > 0);
  });

  it("5. peso + composição: libera tudo; o nutricionista segue bloqueado", async () => {
    await grantTrainer(true, ["WEIGHT", "COMPOSITION"]);
    const view = await getBodyEvolutionForTrainer(trainer, trainer.trainerId!, sid);
    assert.ok(view.latestAssessment!.measurements.length > 0);
    const detail = await getTrainerStudentComprehensive({
      trainerId: trainer.trainerId!,
      studentId: sid,
      actorUserId: trainer.id,
    });
    assert.equal(detail.student.weightKg, 78);
    await assert.rejects(
      () => getBodyEvolutionForNutritionist(nutri, nutri.nutritionistId!, sid),
      is403,
    );
  });

  it("6. revogar bloqueia na hora, e não dá para autorizar quem não tem vínculo", async () => {
    await grantTrainer(false);
    await assert.rejects(() => getBodyEvolutionForTrainer(trainer, trainer.trainerId!, sid), is403);
    await assert.rejects(() =>
      upsertHealthDataPermission(sid, {
        targetType: "TRAINER",
        targetId: strangerTrainer.trainerId!,
        granted: true,
      }),
    );
  });
});
