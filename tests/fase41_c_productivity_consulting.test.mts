import "dotenv/config";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, describe, it } from "node:test";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/crypto";
import {
  attachConsultingProof,
  createConsultingContract,
  createConsultingPlan,
  getConsultingDashboard,
  updateConsultingInvoiceStatus,
} from "../src/modules/consulting/service";
import {
  commitImportJob,
  createImportPreviewJob,
  parseCsvBuffer,
  rollbackImportJob,
} from "../src/modules/imports/service";
import {
  createPeriodizationPlan,
  publishDueScheduledPlans,
  scheduleWorkoutPlanPublication,
} from "../src/modules/periodization/service";
import {
  applyProgramToStudents,
  createTrainingProgram,
  recommendProgramsForProfile,
} from "../src/modules/programs/service";
import { getStudentRoutine } from "../src/modules/routine/service";
import { HttpError } from "../src/modules/tenant/guard";
import { buildContextualWhatsAppLink } from "../src/modules/whatsapp/service";

const tag = crypto.randomBytes(4).toString("hex");
const createdUserIds: string[] = [];

after(async () => {
  if (createdUserIds.length > 0) {
    await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  await db.$disconnect();
});

describe("Fase 4.1-C — Programas, Periodização, Importação, Consultoria & WhatsApp", () => {
  it("cria, recomenda e aplica programa como cópias independentes + periodização sincroniza com Minha Rotina + publicação programada", async () => {
    const trainer = await db.user.create({
      data: {
        name: `Trainer 41C ${tag}`,
        email: `tr41c-${tag}@test.local`,
        passwordHash: await hashPassword("Pass@123456"),
        role: "TRAINER",
        trainerProfile: { create: { approvalStatus: "APPROVED", whatsappNumber: "11999998888" } },
      },
      include: { trainerProfile: true },
    });
    const stu1 = await db.user.create({
      data: {
        name: `Stu1 41C ${tag}`,
        email: `s1-41c-${tag}@test.local`,
        passwordHash: await hashPassword("Pass@123456"),
        role: "STUDENT",
        studentProfile: { create: {} },
      },
      include: { studentProfile: true },
    });
    const stu2 = await db.user.create({
      data: {
        name: `Stu2 41C ${tag}`,
        email: `s2-41c-${tag}@test.local`,
        passwordHash: await hashPassword("Pass@123456"),
        role: "STUDENT",
        studentProfile: { create: {} },
      },
      include: { studentProfile: true },
    });
    createdUserIds.push(trainer.id, stu1.id, stu2.id);

    await db.trainerStudent.createMany({
      data: [
        { trainerId: trainer.trainerProfile!.id, studentId: stu1.studentProfile!.id, status: "ACTIVE" },
        { trainerId: trainer.trainerProfile!.id, studentId: stu2.studentProfile!.id, status: "ACTIVE" },
      ],
    });

    const ex = await db.exercise.findFirstOrThrow({ where: { isActive: true } });
    const prog = await createTrainingProgram(trainer.id, {
      name: `Hipertrofia 41C ${tag}`,
      description: "Programa estruturado ABC",
      category: "HYPERTROPHY",
      goal: "Hipertrofia",
      level: "INTERMEDIATE",
      modality: "STRENGTH",
      divisionType: "ABC",
      frequencyPerWeek: 3,
      estimatedMinutes: 50,
      plannedWeeks: 8,
      environmentType: "CONVENTIONAL",
      daysJson: [
        {
          label: "A",
          name: "Superiores",
          exercises: [{ exerciseId: ex.id, namePt: ex.namePt, sets: 3, repsRange: "10-12" }],
        },
      ],
    });

    const recs = await recommendProgramsForProfile(trainer.id, {
      goal: "Hipertrofia",
      frequencyPerWeek: 3,
      environmentType: "CONVENTIONAL",
    });
    assert.ok(recs.some((r) => r.program.id === prog.id && r.requiresProfessionalReview));

    const applied = await applyProgramToStudents({
      actorUserId: trainer.id,
      trainerId: trainer.trainerProfile!.id,
      programId: prog.id,
      studentIds: [stu1.studentProfile!.id, stu2.studentProfile!.id],
      publishImmediately: false,
    });
    assert.equal(applied.length, 2);
    assert.notEqual(applied[0].plan.id, applied[1].plan.id);

    // Publicação programada só publica ficha APROVADA
    await scheduleWorkoutPlanPublication({
      trainerId: trainer.trainerProfile!.id,
      planId: applied[0].plan.id,
      scheduledPublishAt: new Date(Date.now() - 60_000).toISOString(),
      approvedForScheduledPublish: true,
    });
    await scheduleWorkoutPlanPublication({
      trainerId: trainer.trainerProfile!.id,
      planId: applied[1].plan.id,
      scheduledPublishAt: new Date(Date.now() - 60_000).toISOString(),
      approvedForScheduledPublish: false,
    });
    const pubRes = await publishDueScheduledPlans(trainer.trainerProfile!.id);
    assert.equal(pubRes.count, 1);
    assert.equal(pubRes.publishedIds[0], applied[0].plan.id);

    // Periodização sincroniza com Minha Rotina
    const today = new Date().toISOString().slice(0, 10);
    await createPeriodizationPlan(trainer.trainerProfile!.id, trainer.id, {
      studentId: stu1.studentProfile!.id,
      name: `Macrociclo ${tag}`,
      startsAt: today,
      endsAt: new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10),
      blocks: [
        {
          title: `Bloco Adaptação ${tag}`,
          phaseType: "ADAPTATION",
          startsAt: today,
          endsAt: new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10),
        },
      ],
    });
    const routine = await getStudentRoutine(stu1.studentProfile!.id, today);
    assert.ok(routine.activities.some((a) => a.title === `Bloco Adaptação ${tag}`));

    // Importação CSV + prevenção de duplicidade + rollback
    const csvRows = parseCsvBuffer(Buffer.from("name,email,goal\n=HACK,ok@test.local,Força\n"));
    assert.equal(csvRows[0].name, "HACK"); // fórmula removida

    const impEmail = `imp-${tag}@test.local`;
    const csvContent = `name,email,goal\nAluno Imp,${impEmail},Condicionamento\nDup Trainer,${trainer.email},Força\n`;
    const job = await createImportPreviewJob({
      actorUserId: trainer.id,
      fileName: "alunos.csv",
      fileFormat: "CSV",
      targetType: "STUDENTS",
      contentBase64: Buffer.from(csvContent, "utf8").toString("base64"),
    });
    assert.equal(job.validRows, 1);
    assert.equal(job.duplicateRows, 1);

    const committed = await commitImportJob({
      actorUserId: trainer.id,
      trainerId: trainer.trainerProfile!.id,
      jobId: job.id,
    });
    assert.equal(committed.importedRows, 1);
    const rolledBack = await rollbackImportJob(trainer.id, job.id);
    assert.equal(rolledBack.removedCount, 1);
    const kept=await db.user.findUniqueOrThrow({where:{email:impEmail},include:{studentProfile:{include:{trainerLinks:true}}}});
    createdUserIds.push(kept.id);
    assert.equal(kept.isActive,true);
    assert.equal(kept.studentProfile!.trainerLinks[0].status,"ARCHIVED");

    // Consultoria (comprovante NUNCA auto-confirma pagamento)
    const cPlan = await createConsultingPlan(trainer.id, {
      name: `Consultoria ${tag}`,
      modality: "ONLINE_TRAINING",
      amountCents: 30000,
      billingCycle: "MONTHLY",
    });
    const contract = await createConsultingContract(trainer.id, {
      planId: cPlan.id,
      studentUserId: stu1.id,
    });
    // H-04: profissional NÃO pode criar contrato de consultoria para aluno sem vínculo ativo
    const unlinkedStu = await db.user.create({
      data: {
        name: `Unlinked ${tag}`,
        email: `unl-41c-${tag}@test.local`,
        passwordHash: await hashPassword("Pass@123456"),
        role: "STUDENT",
        studentProfile: { create: {} },
      },
    });
    createdUserIds.push(unlinkedStu.id);
    await assert.rejects(
      () =>
        createConsultingContract(trainer.id, {
          planId: cPlan.id,
          studentUserId: unlinkedStu.id,
        }),
      (e: unknown) => e instanceof HttpError && e.code === "NO_ACTIVE_LINK",
    );
    const inv = await db.consultingInvoice.findFirstOrThrow({ where: { contractId: contract.id } });
    const afterProof = await attachConsultingProof(stu1.id, inv.id, "https://example.com/comprovante.png");
    assert.equal(afterProof.status, "PENDING");
    assert.equal(afterProof.proofApproved, false);

    await updateConsultingInvoiceStatus(trainer.id, {
      invoiceId: inv.id,
      status: "PAID",
      paymentSource: "MANUAL",
    });
    const dash = await getConsultingDashboard(trainer.id);
    assert.equal(dash.summary.receivedManualCents, 30000);

    // Link contextual WhatsApp sem dados clínicos
    const waUrl = buildContextualWhatsAppLink({
      phoneDigits: "5511999998888",
      intent: "REQUEST_SUBSTITUTION",
      exerciseName: "Supino Inclinado",
    });
    assert.ok(waUrl.startsWith("https://wa.me/5511999998888?text="));
    assert.ok(decodeURIComponent(waUrl).includes("Supino Inclinado"));
  });
});
