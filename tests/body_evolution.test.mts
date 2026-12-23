import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import "dotenv/config";
import { decryptSecret, encryptSecret } from "../src/lib/crypto";
import { db } from "../src/lib/db";
import {
  parseBodyCompositionMeasurement,
  parseWeightScaleMeasurement,
} from "../src/modules/body-evolution/ble/parser";
import {
  BODY_METRICS_CATALOG,
  buildMetricSeries,
  computeBodyBmi,
  computeBodyComparison,
  computeDerivedBodyMetrics,
  computeNextWeighingDate,
  isWeighingScheduledOnDate,
  type BodyAssessmentDTO,
} from "../src/modules/body-evolution/contracts";
import { parseWithingsMeasureGroups } from "../src/modules/body-evolution/connectors/withings";
import { generateBodyEvolutionPdf } from "../src/modules/body-evolution/pdf-generator";
import {
  createBodyAssessment,
  deleteBodyAssessment,
  getBodyAssessmentDetail,
  getBodyEvolutionForNutritionist,
  getBodyEvolutionForTrainer,
  getStudentBodyHomeCard,
  registerConnectedDevice,
  updateBodyAssessment,
  upsertHealthDataPermission,
  upsertWeighingSchedule,
} from "../src/modules/body-evolution/service";
import { getStudentRoutine } from "../src/modules/routine/service";

function makeDto(overrides: Partial<BodyAssessmentDTO>): BodyAssessmentDTO {
  return {
    id: overrides.id ?? "a1",
    studentId: "s1",
    recordedByUserId: null,
    recordedByRole: "STUDENT",
    connectedDeviceId: null,
    integrationConnectionId: null,
    physicalAssessmentId: null,
    measuredAt: overrides.measuredAt ?? "2026-12-01T10:00:00.000Z",
    localDate: overrides.localDate ?? "2026-12-01",
    syncedAt: null,
    weightKg: overrides.weightKg ?? 90,
    heightCm: overrides.heightCm ?? 180,
    bmi: overrides.bmi ?? 27.78,
    sourceType: overrides.sourceType ?? "MANUAL_COMPLETE",
    measurementOrigin: overrides.measurementOrigin ?? "MANUAL",
    deviceManufacturer: overrides.deviceManufacturer ?? null,
    deviceModel: null,
    externalMeasurementId: null,
    needsUserConfirmation: false,
    confirmedAt: "2026-12-01T10:00:00.000Z",
    notes: null,
    measurements: overrides.measurements ?? [],
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
  };
}

describe("Evolução Corporal — Regras puras, BLE, Withings, Cripto & PDF", () => {
  it("mantém os 16 indicadores e separa Massa magra de Massa muscular", () => {
    assert.equal(BODY_METRICS_CATALOG.length, 16);
    const lean = BODY_METRICS_CATALOG.find((m) => m.code === "lean_mass_kg");
    const muscle = BODY_METRICS_CATALOG.find((m) => m.code === "muscle_mass_kg");
    assert.ok(lean && muscle);
    assert.notEqual(lean.namePt, muscle.namePt);

    const { bmi, derived } = computeDerivedBodyMetrics(100, 180, [
      { metricCode: "body_fat_pct", value: 25, unit: "%", origin: "ESTIMATED" },
    ]);
    assert.equal(bmi, 30.86);
    assert.equal(computeBodyBmi(null, 180), null);
    assert.ok(derived.some((d) => d.metricCode === "fat_mass_kg" && d.value === 25));
    assert.ok(derived.some((d) => d.metricCode === "lean_mass_kg" && d.value === 75));
    // Nunca deriva massa muscular automaticamente a partir de massa magra!
    assert.equal(derived.some((d) => d.metricCode === "muscle_mass_kg"), false);
  });

  it("não trata ausentes como zero e bloqueia comparação direta de índice proprietário entre marcas", () => {
    const a = makeDto({
      id: "a1",
      localDate: "2026-11-22",
      weightKg: 98.4,
      deviceManufacturer: "Withings",
      measurements: [
        {
          id: "m1",
          metricCode: "body_fat_pct",
          namePt: "Gordura corporal",
          value: 29.2,
          unit: "%",
          origin: "ESTIMATED",
          manufacturerScaleTag: "Withings",
          isProprietaryIndex: false,
          rawPayloadKey: null,
        },
        {
          id: "m2",
          metricCode: "visceral_fat_index",
          namePt: "Gordura visceral",
          value: 11,
          unit: "índice",
          origin: "ESTIMATED",
          manufacturerScaleTag: "Withings",
          isProprietaryIndex: true,
          rawPayloadKey: null,
        },
      ],
    });
    const b = makeDto({
      id: "a2",
      localDate: "2026-12-20",
      weightKg: 96.8,
      deviceManufacturer: "Xiaomi",
      measurements: [
        {
          id: "m3",
          metricCode: "body_fat_pct",
          namePt: "Gordura corporal",
          value: 27.8,
          unit: "%",
          origin: "ESTIMATED",
          manufacturerScaleTag: "Xiaomi",
          isProprietaryIndex: false,
          rawPayloadKey: null,
        },
        {
          id: "m4",
          metricCode: "visceral_fat_index",
          namePt: "Gordura visceral",
          value: 9,
          unit: "índice",
          origin: "ESTIMATED",
          manufacturerScaleTag: "Xiaomi",
          isProprietaryIndex: true,
          rawPayloadKey: null,
        },
      ],
    });

    const cmp = computeBodyComparison(a, b);
    const weightRow = cmp.rows.find((r) => r.metricCode === "weight_kg");
    assert.equal(weightRow?.delta, -1.6);

    const bfRow = cmp.rows.find((r) => r.metricCode === "body_fat_pct");
    assert.equal(bfRow?.delta, -1.4);
    assert.equal(bfRow?.deltaUnit, "p.p.");

    const viscRow = cmp.rows.find((r) => r.metricCode === "visceral_fat_index");
    assert.equal(viscRow?.comparable, false);
    assert.equal(viscRow?.delta, null);
    assert.equal(cmp.hasIncompatibleProprietaryMetrics, true);

    // Série não preenche lacunas com zeros
    const emptySeries = buildMetricSeries([a, b], "bone_mass_kg");
    assert.equal(emptySeries.length, 0);
  });

  it("decodifica BLE GATT 0x2A9D (SI e Imperial) e 0x2A9C (composição corporal)", () => {
    // 0x2A9D SI: flags=0x00, weight=16500 * 0.005 = 82.5 kg
    const bufSi = new ArrayBuffer(3);
    const viewSi = new DataView(bufSi);
    viewSi.setUint8(0, 0x00);
    viewSi.setUint16(1, 16500, true);
    const parsedSi = parseWeightScaleMeasurement(viewSi);
    assert.equal(parsedSi.weightKg, 82.5);
    assert.equal(parsedSi.unitReported, "kg");

    // 0x2A9D Imperial: flags=0x01, weight=20000 * 0.01 = 200 lb ≈ 90.72 kg
    const bufImp = new ArrayBuffer(3);
    const viewImp = new DataView(bufImp);
    viewImp.setUint8(0, 0x01);
    viewImp.setUint16(1, 20000, true);
    const parsedImp = parseWeightScaleMeasurement(viewImp);
    assert.equal(parsedImp.unitReported, "lb");
    assert.equal(parsedImp.weightKg, 90.72);

    // 0x2A9C: body fat 18.5% (185) + BMR (bit 3) + muscle mass (bit 5) + fat-free mass (bit 6)
    const bufComp = new ArrayBuffer(10);
    const viewComp = new DataView(bufComp);
    viewComp.setUint16(0, 0x0008 | 0x0020 | 0x0040, true);
    viewComp.setUint16(2, 185, true); // 18.5%
    viewComp.setUint16(4, 7000, true); // 7000 kJ ≈ 1673 kcal
    viewComp.setUint16(6, 7000, true); // 35.0 kg muscle
    viewComp.setUint16(8, 13000, true); // 65.0 kg fat-free
    const parsedComp = parseBodyCompositionMeasurement(viewComp);
    assert.equal(parsedComp.bodyFatPercent, 18.5);
    assert.equal(parsedComp.bmrKcal, 1673);
    assert.equal(parsedComp.muscleMassKg, 35);
    assert.equal(parsedComp.fatFreeMassKg, 65);
  });

  it("normaliza payload oficial Withings e ignora metas (category 2)", () => {
    const out = parseWithingsMeasureGroups([
      {
        grpid: 1001,
        date: 1766188800,
        category: 1,
        measures: [
          { value: 84500, type: 1, unit: -3 },
          { value: 192, type: 6, unit: -1 },
          { value: 65, type: 11, unit: 0 },
        ],
      },
      {
        grpid: 1002,
        date: 1766188800,
        category: 2,
        measures: [{ value: 78000, type: 1, unit: -3 }],
      },
    ]);
    assert.equal(out.length, 1);
    assert.equal(out[0].weightKg, 84.5);
    assert.equal(out[0].externalMeasurementId, "withings:1001");
    assert.ok(out[0].measurements.some((m) => m.metricCode === "body_fat_pct" && m.value === 19.2));
    assert.ok(out[0].measurements.some((m) => m.metricCode === "heart_rate_bpm" && m.value === 65));
  });

  it("criptografa e descriptografa tokens OAuth com AES-256-GCM", () => {
    const secret = "withings-access-token-secret-123";
    const cipher = encryptSecret(secret);
    assert.ok(cipher.startsWith("v1:"));
    assert.ok(!cipher.includes(secret));
    assert.equal(decryptSecret(cipher), secret);
  });

  it("agenda pesagem corretamente para DAILY, WEEKLY, BIWEEKLY, MONTHLY e CUSTOM", () => {
    assert.equal(
      isWeighingScheduledOnDate(
        { enabled: true, frequency: "DAILY", daysOfWeek: [], anchorDate: "2026-12-01" },
        "2026-12-05",
      ),
      true,
    );
    assert.equal(
      isWeighingScheduledOnDate(
        { enabled: true, frequency: "CUSTOM", customIntervalDays: 10, daysOfWeek: [], anchorDate: "2026-12-01" },
        "2026-12-11",
      ),
      true,
    );
    assert.equal(
      isWeighingScheduledOnDate(
        { enabled: true, frequency: "CUSTOM", customIntervalDays: 10, daysOfWeek: [], anchorDate: "2026-12-01" },
        "2026-12-12",
      ),
      false,
    );
    const next = computeNextWeighingDate(
      { enabled: true, frequency: "WEEKLY", daysOfWeek: [1], anchorDate: "2026-12-20" },
      "2026-12-20",
      true,
    );
    assert.equal(next, "2026-12-21");
  });

  it("gera PDF 1.4 válido com cabeçalho %PDF-1.4 e tamanho consistente", () => {
    const pdf = generateBodyEvolutionPdf({
      studentName: "João da Silva",
      periodLabel: "Últimos 90 dias",
      issuedAtIso: new Date().toISOString(),
      initialWeightKg: 98.4,
      currentWeightKg: 96.8,
      weightDeltaKg: -1.6,
      latestSourceLabel: "Balança Bluetooth",
      professionalNotes: "Acompanhamento de rotina.",
      weightSeries: [
        { date: "2026-11-22", weightKg: 98.4, source: "MANUAL_SIMPLE" },
        { date: "2026-12-20", weightKg: 96.8, source: "BLUETOOTH_SCALE" },
      ],
      comparison: null,
    });
    assert.ok(pdf.length > 500);
    assert.equal(pdf.subarray(0, 8).toString("latin1"), "%PDF-1.4");
    assert.ok(pdf.toString("latin1").includes("%%EOF"));
  });
});

describe("Evolução Corporal — Persistência DB, Dedupe, Rotina, Isolamento & LGPD", () => {
  const stamp = Date.now();
  const createdUserIds: string[] = [];

  after(async () => {
    if (createdUserIds.length > 0) {
      await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await db.$disconnect();
  });

  it("persiste CRUD auditado, deduplicação multi-origem, balança compartilhada, rotina e revogação LGPD", async () => {
    const trainerUser = await db.user.create({
      data: {
        email: `be-tr-${stamp}@test.local`,
        passwordHash: "x:y",
        name: "Personal Teste BE",
        role: "TRAINER",
        trainerProfile: { create: {} },
      },
      include: { trainerProfile: true },
    });
    const nutriUser = await db.user.create({
      data: {
        email: `be-nu-${stamp}@test.local`,
        passwordHash: "x:y",
        name: "Nutri Teste BE",
        role: "NUTRITIONIST",
        nutritionistProfile: { create: {} },
      },
      include: { nutritionistProfile: true },
    });
    const stuA = await db.user.create({
      data: {
        email: `be-sa-${stamp}@test.local`,
        passwordHash: "x:y",
        name: "Aluno A BE",
        role: "STUDENT",
        studentProfile: { create: { heightCm: 178, timezone: "America/Sao_Paulo" } },
      },
      include: { studentProfile: true },
    });
    const stuB = await db.user.create({
      data: {
        email: `be-sb-${stamp}@test.local`,
        passwordHash: "x:y",
        name: "Aluno B BE",
        role: "STUDENT",
        studentProfile: { create: { heightCm: 170 } },
      },
      include: { studentProfile: true },
    });
    const merchant = await db.user.create({
      data: {
        email: `be-me-${stamp}@test.local`,
        passwordHash: "x:y",
        name: "Lojista BE",
        role: "MERCHANT",
        merchantProfile: { create: { businessName: "Loja BE LTDA" } },
      },
    });
    createdUserIds.push(trainerUser.id, nutriUser.id, stuA.id, stuB.id, merchant.id);

    const trainerId = trainerUser.trainerProfile!.id;
    const nutriId = nutriUser.nutritionistProfile!.id;
    const studentAId = stuA.studentProfile!.id;
    const studentBId = stuB.studentProfile!.id;

    await db.trainerStudent.create({ data: { trainerId, studentId: studentAId, status: "ACTIVE" } });
    await db.nutritionistPatient.create({ data: { nutritionistId: nutriId, studentId: studentAId, status: "ACTIVE" } });

    // 1. Criação manual completa + auditoria
    const actorA = {
      id: stuA.id,
      role: "STUDENT" as const,
      email: stuA.email,
      name: stuA.name,
      isActive: true,
      trainerId: null,
      studentId: studentAId,
    };
    const actorB = {
      id: stuB.id,
      role: "STUDENT" as const,
      email: stuB.email,
      name: stuB.name,
      isActive: true,
      trainerId: null,
      studentId: studentBId,
    };
    const actorMerchant = {
      id: merchant.id,
      role: "MERCHANT" as const,
      email: merchant.email,
      name: merchant.name,
      isActive: true,
      trainerId: null,
      studentId: null,
    };
    const actorTrainer = {
      id: trainerUser.id,
      role: "TRAINER" as const,
      email: trainerUser.email,
      name: trainerUser.name,
      isActive: true,
      trainerId,
      studentId: null,
    };
    const actorNutri = {
      id: nutriUser.id,
      role: "NUTRITIONIST" as const,
      email: nutriUser.email,
      name: nutriUser.name,
      isActive: true,
      trainerId: null,
      studentId: null,
      nutritionistId: nutriId,
    };
    const first = await createBodyAssessment(actorA, studentAId, {
      weightKg: 88.5,
      measuredAt: "2026-12-21T11:00:00.000Z",
      sourceType: "MANUAL_COMPLETE",
      measurements: [{ metricCode: "body_fat_pct", value: 22, unit: "%", origin: "ESTIMATED" }],
    });
    assert.equal(first.deduplicated, false);
    assert.ok(first.assessment.bmi && first.assessment.bmi > 27);

    // 2. Deduplicação multi-origem (BLE + API mesmo peso e janela de 5 min)
    const bleRes = await createBodyAssessment(actorA, studentAId, {
      weightKg: 88.5,
      measuredAt: "2026-12-21T11:02:00.000Z",
      sourceType: "BLUETOOTH_SCALE",
      externalMeasurementId: `ble-${stamp}`,
    });
    assert.equal(bleRes.deduplicated, true);

    // 3. Balança compartilhada exige confirmação do aluno e não altera card da Home
    const sharedDev = await registerConnectedDevice(studentAId, {
      name: "Balança Sala",
      manufacturer: "BLE",
      connectionType: "BLUETOOTH_BLE",
      isSharedScale: true,
    });
    const pendingRes = await createBodyAssessment(actorA, studentAId, {
      weightKg: 62.0,
      measuredAt: "2026-12-21T14:00:00.000Z",
      sourceType: "BLUETOOTH_SCALE",
      connectedDeviceId: sharedDev.id,
    });
    assert.equal(pendingRes.assessment.needsUserConfirmation, true);
    const homeCard = await getStudentBodyHomeCard(studentAId);
    assert.equal(homeCard.currentWeightKg, 88.5);
    assert.equal(homeCard.pendingConfirmCount, 1);

    // 4. Integração com Minha Rotina (agendada + concluída automaticamente)
    await upsertWeighingSchedule(studentAId, { enabled: true, frequency: "DAILY" });
    const routine = await getStudentRoutine(studentAId, "2026-12-21");
    const weighingActivity = routine.activities.find((a) => a.category === "BODY_WEIGHING");
    assert.ok(weighingActivity);
    assert.equal(weighingActivity.status, "COMPLETED");

    // 5. Edição manual gera trilha de auditoria
    await updateBodyAssessment(actorA, first.assessment.id, {
      weightKg: 88.2,
      notes: "Corrigido após conferir jejum",
    });
    const detail = await getBodyAssessmentDetail(actorA, first.assessment.id);
    assert.equal(detail.assessment.weightKg, 88.2);
    assert.ok(detail.auditLogs.some((l) => l.action === "UPDATED"));

    // 6. Isolamento: Aluno B e Lojista bloqueados (403)
    await assert.rejects(
      () => getBodyAssessmentDetail(actorB, first.assessment.id),
      (err: { status?: number }) => err.status === 403,
    );
    await assert.rejects(
      () => getBodyAssessmentDetail(actorMerchant, first.assessment.id),
      (err: { status?: number }) => err.status === 403,
    );

    // 7. Personal e Nutricionista só têm acesso após autorização e até a revogação LGPD
    for (const target of [
      { targetType: "TRAINER" as const, targetId: trainerId },
      { targetType: "NUTRITIONIST" as const, targetId: nutriId },
    ]) {
      await upsertHealthDataPermission(studentAId, { ...target, granted: true });
    }
    const trView = await getBodyEvolutionForTrainer(actorTrainer, trainerId, studentAId);
    assert.equal(trView.summary.currentWeightKg, 88.2);

    await upsertHealthDataPermission(studentAId, {
      targetType: "TRAINER",
      targetId: trainerId,
      granted: false,
    });
    await assert.rejects(
      () => getBodyEvolutionForTrainer(actorTrainer, trainerId, studentAId),
      (err: { status?: number }) => err.status === 403,
    );

    const nuView = await getBodyEvolutionForNutritionist(actorNutri, nutriId, studentAId);
    assert.equal(nuView.summary.currentWeightKg, 88.2);

    // 8. Exclusão lógica preserva histórico de auditoria
    await deleteBodyAssessment(actorA, first.assessment.id);
    const softDeleted = await db.bodyAssessment.findUnique({ where: { id: first.assessment.id } });
    assert.ok(softDeleted?.deletedAt);
  });
});
