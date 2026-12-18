import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db";
import { createSessionRecord, validateSessionToken } from "../src/lib/auth";
import { hashPassword } from "../src/lib/crypto";
import { HttpError } from "../src/modules/tenant/guard";
import { setUserActiveStatusByAdmin } from "../src/modules/admin/service";
import {
  computeBmi,
  computeBodyMassBreakdown,
} from "../src/modules/assessments/contracts";
import { stripUnnecessaryImageMetadata } from "../src/modules/assessments/photo-storage";
import {
  comparePhysicalAssessments,
  createPhysicalAssessment,
  deleteProgressPhoto,
  getAnamnesisForStudent,
  getAnamnesisForTrainer,
  getAuthorizedPhotoFile,
  getBodyEvolutionSummary,
  listProgressPhotos,
  listStudentAssessmentsForStudent,
  publishPhysicalAssessment,
  updatePhotoSharing,
  updatePhysicalAssessment,
  uploadProgressPhoto,
  upsertAnamnesisForTrainer,
} from "../src/modules/assessments/service";

function createMinimalJpegWithExif(): Buffer {
  // SOI + APP1 (EXIF dummy) + SOF/SOS minimal bytes + EOI
  const soi = Buffer.from([0xff, 0xd8]);
  // APP1 segment: FF E1 <len=10> "Exif\0\0XX"
  const app1 = Buffer.from([
    0xff, 0xe1, 0x00, 0x0a, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x58, 0x58,
  ]);
  const sosAndData = Buffer.from([
    0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xab, 0xcd,
    0xff, 0xd9,
  ]);
  return Buffer.concat([soi, app1, sosAndData]);
}

function createMinimalWebpWithExif(): Buffer {
  const chunk = (fourCc: string, payload: Buffer) => {
    const pad = payload.length & 1;
    const header = Buffer.alloc(8);
    header.write(fourCc, 0, "ascii");
    header.writeUInt32LE(payload.length, 4);
    return Buffer.concat([header, payload, ...(pad ? [Buffer.from([0])] : [])]);
  };
  const vp8 = chunk("VP8 ", Buffer.from([0x30, 0x01, 0x00, 0x9d, 0x01, 0x2a, 0x01, 0x00, 0x01, 0x00]));
  const exif = chunk("EXIF", Buffer.from("Exif\0\0SecretGPS"));
  const xmp = chunk("XMP ", Buffer.from("<xmp>GPS</xmp>"));
  const body = Buffer.concat([vp8, exif, xmp]);
  const riff = Buffer.alloc(12);
  riff.write("RIFF", 0, "ascii");
  riff.writeUInt32LE(4 + body.length, 4);
  riff.write("WEBP", 8, "ascii");
  return Buffer.concat([riff, body]);
}

describe("Fase 1 Bloco 1 — Anamnese, Avaliações Físicas, Fotos Privadas e Admin/LGPD", () => {
  const suffix = String(Date.now());
  const createdUserIds: string[] = [];

  let adminId = "";
  let trainerAId = "";
  let trainerAUserId = "";
  let trainerBId = "";
  let trainerBUserId = "";
  let studentAId = "";
  let studentAUserId = "";
  let studentBId = "";
  let studentBUserId = "";

  before(async () => {
    const pwHash = await hashPassword("TesteFase1@123");

    const admin = await db.user.create({
      data: {
        name: `Admin F1 ${suffix}`,
        email: `admin.f1.${suffix}@test.dev`,
        passwordHash: pwHash,
        role: "ADMIN",
        isActive: true,
      },
    });
    adminId = admin.id;
    createdUserIds.push(admin.id);

    const tA = await db.user.create({
      data: {
        name: `Personal F1 A ${suffix}`,
        email: `trainer.f1.a.${suffix}@test.dev`,
        passwordHash: pwHash,
        role: "TRAINER",
        isActive: true,
        trainerProfile: { create: { cref: "111222-G/SP" } },
      },
      include: { trainerProfile: true },
    });
    trainerAUserId = tA.id;
    trainerAId = tA.trainerProfile!.id;
    createdUserIds.push(tA.id);

    const tB = await db.user.create({
      data: {
        name: `Personal F1 B ${suffix}`,
        email: `trainer.f1.b.${suffix}@test.dev`,
        passwordHash: pwHash,
        role: "TRAINER",
        isActive: true,
        trainerProfile: { create: { cref: "333444-G/SP" } },
      },
      include: { trainerProfile: true },
    });
    trainerBUserId = tB.id;
    trainerBId = tB.trainerProfile!.id;
    createdUserIds.push(tB.id);

    const sA = await db.user.create({
      data: {
        name: `Aluno F1 A ${suffix}`,
        email: `student.f1.a.${suffix}@test.dev`,
        passwordHash: pwHash,
        role: "STUDENT",
        isActive: true,
        lgpdConsentAt: new Date(),
        studentProfile: {
          create: { goal: "Composição corporal", timezone: "America/Sao_Paulo" },
        },
      },
      include: { studentProfile: true },
    });
    studentAUserId = sA.id;
    studentAId = sA.studentProfile!.id;
    createdUserIds.push(sA.id);

    const sB = await db.user.create({
      data: {
        name: `Aluno F1 B ${suffix}`,
        email: `student.f1.b.${suffix}@test.dev`,
        passwordHash: pwHash,
        role: "STUDENT",
        isActive: true,
        lgpdConsentAt: new Date(),
        studentProfile: {
          create: { goal: "Força", timezone: "America/Sao_Paulo" },
        },
      },
      include: { studentProfile: true },
    });
    studentBUserId = sB.id;
    studentBId = sB.studentProfile!.id;
    createdUserIds.push(sB.id);

    await db.trainerStudent.createMany({
      data: [
        { trainerId: trainerAId, studentId: studentAId, status: "ACTIVE" },
        { trainerId: trainerBId, studentId: studentBId, status: "ACTIVE" },
      ],
    });
  });

  after(async () => {
    const privateDirA = path.resolve(
      process.cwd(),
      "data",
      "private-photos",
      studentAId,
    );
    await fs.rm(privateDirA, { recursive: true, force: true }).catch(() => undefined);

    if (createdUserIds.length > 0) {
      await db.auditLog.deleteMany({
        where: { actorUserId: { in: createdUserIds } },
      });
      await db.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await db.$disconnect();
  });

  it("1. Anamnese: cadastro completo, consulta do aluno e isolamento cross-tenant (403)", async () => {
    const saved = await upsertAnamnesisForTrainer(
      trainerAId,
      studentAId,
      trainerAUserId,
      {
        sportExperience: "3 anos de musculação",
        weeklyTrainingFreq: 4,
        primaryGoals: "Hipertrofia e corrida 5K",
        reportedLimitations: "Desconforto leve no ombro direito",
        injuryHistory: "Entorse tornozelo em 2023",
        voluntaryMedications: "Nenhum informado",
      },
    );
    assert.equal(saved.weeklyTrainingFreq, 4);

    const byStudent = await getAnamnesisForStudent(studentAId);
    assert.equal(byStudent?.sportExperience, "3 anos de musculação");

    await assert.rejects(
      () => getAnamnesisForTrainer(trainerBId, studentAId, trainerBUserId),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    );
  });

  it("2. Avaliação Física: rascunho oculto ao aluno, publicação notifica, edição preserva revisão e comparação neutra", async () => {
    assert.equal(computeBmi(80, 180), 24.69);
    const breakdown = computeBodyMassBreakdown(80, 20);
    assert.equal(breakdown.fatMassKg, 16);
    assert.equal(breakdown.leanMassKg, 64);

    const ass1 = await createPhysicalAssessment(
      trainerAId,
      studentAId,
      trainerAUserId,
      {
        assessmentDate: "2026-10-01",
        status: "DRAFT",
        weightKg: 82,
        heightCm: 180,
        measurements: { waistCm: 88, rightArmCm: 35, leftArmCm: 34.5 },
        composition: {
          bodyFatPercent: 20,
          source: "MEASURED",
          formulaUsed: "Pollock 7 dobras",
        },
      },
    );
    assert.equal(ass1.status, "DRAFT");

    // Rascunho não aparece para o aluno
    const beforePub = await listStudentAssessmentsForStudent(studentAId);
    assert.equal(beforePub.length, 0);

    // Publicação libera para o aluno e dispara notificação
    const published1 = await publishPhysicalAssessment(
      trainerAId,
      ass1.id,
      trainerAUserId,
    );
    assert.equal(published1.status, "PUBLISHED");

    const notifs = await db.notification.findMany({
      where: { userId: studentAUserId, type: "ASSESSMENT_AVAILABLE" },
    });
    assert.equal(notifs.length, 1);

    // Edição pós-publicação preserva histórico anterior em revisionHistory
    const revised = await updatePhysicalAssessment(
      trainerAId,
      ass1.id,
      trainerAUserId,
      { weightKg: 81.5, notes: "Correção balança calibrada" },
    );
    assert.equal(revised.version, 2);
    assert.equal(revised.revisionHistory.length, 1);
    assert.equal(revised.revisionHistory[0].weightKg, 82);

    // Segunda avaliação para comparação e evolução corporal
    const ass2 = await createPhysicalAssessment(
      trainerAId,
      studentAId,
      trainerAUserId,
      {
        assessmentDate: "2026-12-01",
        status: "DRAFT",
        weightKg: 79.5,
        heightCm: 180,
        measurements: { waistCm: 84, rightArmCm: 35.5 },
        composition: { bodyFatPercent: 16, source: "MEASURED" },
      },
    );
    await publishPhysicalAssessment(trainerAId, ass2.id, trainerAUserId);

    const comp = await comparePhysicalAssessments(ass1.id, ass2.id, {
      studentId: studentAId,
    });
    assert.equal(comp.deltas.weightKg, -2);
    assert.equal(comp.deltas.waistCm, -4);

    const evo = await getBodyEvolutionSummary(studentAId);
    assert.equal(evo.totalPublishedAssessments, 2);
    assert.equal(evo.points[1].leanMassKg, 66.78);
  });

  it("3. Fotografias Privadas: rejeita arquivo inválido, remove EXIF, controla shareWithTrainer e apaga arquivo físico", async () => {
    const studentASession = {
      id: studentAUserId,
      name: "Aluno A",
      email: "",
      role: "STUDENT" as const,
      isActive: true,
      trainerId: null,
      studentId: studentAId,
    };
    const studentBSession = {
      id: studentBUserId,
      name: "Aluno B",
      email: "",
      role: "STUDENT" as const,
      isActive: true,
      trainerId: null,
      studentId: studentBId,
    };
    const trainerASession = {
      id: trainerAUserId,
      name: "Personal A",
      email: "",
      role: "TRAINER" as const,
      isActive: true,
      trainerId: trainerAId,
      studentId: null,
    };

    // Rejeita buffer não-imagem
    await assert.rejects(
      () =>
        uploadProgressPhoto(studentASession, {
          studentId: studentAId,
          pose: "FRONT",
          takenDate: "2026-12-18",
          buffer: Buffer.from("texto-malicioso-nao-e-imagem"),
          shareWithTrainer: true,
        }),
      (err: unknown) =>
        err instanceof HttpError && err.code === "INVALID_IMAGE_FORMAT",
    );

    const rawJpegWithExif = createMinimalJpegWithExif();
    const stripped = stripUnnecessaryImageMetadata(rawJpegWithExif, "image/jpeg");
    assert.ok(stripped.length < rawJpegWithExif.length);
    assert.equal(stripped.includes(Buffer.from("Exif")), false);

    const rawWebpWithExif = createMinimalWebpWithExif();
    const strippedWebp = stripUnnecessaryImageMetadata(rawWebpWithExif, "image/webp");
    assert.ok(strippedWebp.length < rawWebpWithExif.length);
    assert.equal(strippedWebp.includes(Buffer.from("EXIF")), false);
    assert.equal(strippedWebp.includes(Buffer.from("XMP ")), false);
    assert.equal(strippedWebp.includes(Buffer.from("VP8 ")), true);

    // Rejeita assessmentId de outro tenant ou inexistente
    await assert.rejects(
      () =>
        uploadProgressPhoto(studentASession, {
          studentId: studentAId,
          pose: "FRONT",
          takenDate: "2026-12-18",
          buffer: rawJpegWithExif,
          assessmentId: "non-existent-assessment-id",
        }),
      (err: unknown) =>
        err instanceof HttpError &&
        err.status === 403 &&
        err.code === "FORBIDDEN_ASSESSMENT_REFERENCE",
    );

    const uploaded = await uploadProgressPhoto(studentASession, {
      studentId: studentAId,
      pose: "FRONT",
      takenDate: "2026-12-18",
      buffer: rawJpegWithExif,
      shareWithTrainer: false,
      notes: "Foto privada inicial",
    });

    const dbPhoto = await db.progressPhoto.findUniqueOrThrow({
      where: { id: uploaded.id },
    });
    const privatePath = path.resolve(
      process.cwd(),
      "data",
      "private-photos",
      dbPhoto.storageKey,
    );
    const existsOnDisk = await fs
      .access(privatePath)
      .then(() => true)
      .catch(() => false);
    assert.equal(existsOnDisk, true);

    // Aluno B é bloqueado (403)
    await assert.rejects(
      () => getAuthorizedPhotoFile(studentBSession, uploaded.id),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    );

    // Personal A é bloqueado (403) enquanto shareWithTrainer = false (leitura E exclusão)
    const trainerPhotosBefore = await listProgressPhotos(trainerASession, studentAId);
    assert.equal(trainerPhotosBefore.length, 0);
    await assert.rejects(
      () => getAuthorizedPhotoFile(trainerASession, uploaded.id),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    );
    await assert.rejects(
      () => deleteProgressPhoto(trainerASession, uploaded.id),
      (err: unknown) => err instanceof HttpError && err.status === 403,
    );

    // Após aluno autorizar compartilhamento, Personal A consegue acessar
    await updatePhotoSharing(studentAId, uploaded.id, true, studentAUserId);
    const trainerPhotosAfter = await listProgressPhotos(trainerASession, studentAId);
    assert.equal(trainerPhotosAfter.length, 1);
    const fileRes = await getAuthorizedPhotoFile(trainerASession, uploaded.id);
    assert.equal(fileRes.mimeType, "image/jpeg");

    // Exclusão remove do disco e marca deletedAt
    await deleteProgressPhoto(studentASession, uploaded.id);
    const existsAfterDelete = await fs
      .access(privatePath)
      .then(() => true)
      .catch(() => false);
    assert.equal(existsAfterDelete, false);
  });

  it("4. Admin: desativar conta revoga sessões ativas imediatamente e reativação restaura conta", async () => {
    const { rawToken } = await createSessionRecord(trainerBUserId);
    const validBefore = await validateSessionToken(rawToken);
    assert.ok(validBefore);

    await setUserActiveStatusByAdmin({
      targetUserId: trainerBUserId,
      adminUserId: adminId,
      isActive: false,
    });

    const validAfterDisable = await validateSessionToken(rawToken);
    assert.equal(validAfterDisable, null);

    const reactivated = await setUserActiveStatusByAdmin({
      targetUserId: trainerBUserId,
      adminUserId: adminId,
      isActive: true,
    });
    assert.equal(reactivated.isActive, true);
  });
});
