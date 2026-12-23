/**
 * Minha Saúde — serviço do aluno (Fase 1).
 * Reutiliza MedicationTreatment/MedicationApplication (módulo Força) e HealthDataPermission.
 * Registro e organização apenas: sem dose recomendada, sem conversão mg↔mL, sem compensação,
 * sem diagnóstico. Toda alteração grava revisão (antes/depois) para auditoria.
 */
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { addDaysToLocalDate, formatLocalDate, normalizeTimezone } from "@/lib/timezone";
import { isBlockedProduct, MIN_WEEKLY_GAP_DAYS } from "@/modules/forca/engine";
import { createRoutineReminder, deleteRoutineReminder } from "@/modules/reminders/service";
import { HttpError } from "@/modules/tenant/guard";
import {
  needsSafetyNotice,
  NEUTRAL_REMINDER,
  ROLE_SHARE_OPTIONS,
  type AppointmentInput,
  type ApplicationInput,
  type CheckInInput,
  type CreateTreatmentInput,
  type LotInput,
  type MovementInput,
  type PreferencesInput,
  type PrescriptionInput,
  type ShareCategory,
  type SymptomInput,
  type UpdateTreatmentInput,
} from "./contracts";
import {
  deriveTreatmentStatus,
  divergenceNote,
  lotBalance,
  nextScheduled,
  scheduledDatesInRange,
  scheduledState,
  stockAlerts,
  versionOnDate,
  type ScheduleVersion,
} from "./rules";

type Tx = Prisma.TransactionClient;

const num = (v: { toString(): string } | null | undefined): number | null =>
  v === null || v === undefined ? null : Number(v.toString());

async function clock(studentId: string, now = new Date()) {
  const s = await db.studentProfile.findUniqueOrThrow({
    where: { id: studentId },
    select: { timezone: true, userId: true },
  });
  const timezone = normalizeTimezone(s.timezone);
  return { timezone, today: formatLocalDate(now, timezone), userId: s.userId };
}

async function revise(
  tx: Tx,
  studentId: string,
  actorUserId: string | null,
  entityType: string,
  entityId: string,
  action: "CREATE" | "UPDATE" | "DELETE",
  before: unknown,
  after: unknown,
) {
  await tx.healthRecordRevision.create({
    data: {
      studentId,
      actorUserId,
      entityType,
      entityId,
      action,
      beforeJson: (before ?? undefined) as Prisma.InputJsonValue | undefined,
      afterJson: (after ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });
}

const snap = (row: object | null) =>
  row ? (JSON.parse(JSON.stringify(row)) as Record<string, unknown>) : null;

// ─── Perfil / módulo ─────────────────────────────────────────────

export async function getProfile(studentId: string) {
  return db.healthProfile.upsert({
    where: { studentId },
    create: { studentId },
    update: {},
  });
}

export async function setModuleEnabled(studentId: string, enabled: boolean) {
  // Ocultar o módulo nunca apaga registros.
  await db.healthProfile.upsert({
    where: { studentId },
    create: { studentId, moduleEnabled: enabled },
    update: { moduleEnabled: enabled },
  });
}

// ─── Tratamentos ─────────────────────────────────────────────────

function versionDTO(v: {
  id: string;
  version: number;
  prescribedDoseMg: Prisma.Decimal | null;
  prescribedVolumeMl: Prisma.Decimal | null;
  scheduleType: string;
  intervalDays: number | null;
  weekday: number | null;
  timeOfDay: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  source: string;
  prescriberName: string | null;
  documentId: string | null;
  notes: string | null;
  createdAt: Date;
}) {
  return {
    id: v.id,
    version: v.version,
    prescribedDoseMg: num(v.prescribedDoseMg),
    prescribedVolumeMl: num(v.prescribedVolumeMl),
    scheduleType: v.scheduleType,
    intervalDays: v.intervalDays,
    weekday: v.weekday,
    timeOfDay: v.timeOfDay,
    effectiveFrom: v.effectiveFrom,
    effectiveTo: v.effectiveTo,
    source: v.source,
    prescriberName: v.prescriberName,
    documentId: v.documentId,
    notes: v.notes,
    createdAt: v.createdAt.toISOString(),
  };
}

type TreatmentWithVersions = Prisma.MedicationTreatmentGetPayload<{
  include: { prescriptionVersions: true };
}>;

function treatmentDTO(t: TreatmentWithVersions, today: string, lastApplicationDate: string | null) {
  const versions = [...t.prescriptionVersions].sort((a, b) => a.version - b.version);
  const status = deriveTreatmentStatus(t);
  const current = versionOnDate(versions, today) ?? versions[versions.length - 1] ?? null;
  // A próxima data prescrita pula o dia que já tem registro (não muda a agenda nem compensa).
  const fromDay = lastApplicationDate && lastApplicationDate >= today ? addDaysToLocalDate(lastApplicationDate, 1) : today;
  const next =
    status === "ACTIVE"
      ? nextScheduled(
          versions.map((v) => ({
            scheduleType: v.scheduleType,
            intervalDays: v.intervalDays,
            weekday: v.weekday,
            timeOfDay: v.timeOfDay,
            effectiveFrom: v.effectiveFrom,
            effectiveTo: v.effectiveTo,
          })),
          fromDay,
        )
      : null;
  return {
    id: t.id,
    medicationName: t.productName,
    activeIngredient: t.activeIngredient,
    manufacturer: t.manufacturer,
    presentation: t.presentation,
    concentrationMgPerMl: num(t.concentrationMgPerMl),
    prescriber: t.prescriber,
    nextVisitDate: t.nextVisitDate,
    notes: t.notes,
    status,
    startedAt: t.startedAt.toISOString(),
    endedAt: t.endedAt?.toISOString() ?? null,
    pausedAt: t.pausedAt?.toISOString() ?? null,
    currentVersion: current ? versionDTO(current) : null,
    versionsCount: versions.length,
    nextScheduled: next,
    lastApplicationDate,
  };
}

export type TreatmentDTO = ReturnType<typeof treatmentDTO>;

export async function listTreatments(studentId: string, now = new Date()) {
  const { today } = await clock(studentId, now);
  const treatments = await db.medicationTreatment.findMany({
    where: { studentId },
    orderBy: [{ active: "desc" }, { createdAt: "desc" }],
    include: { prescriptionVersions: true },
  });
  const lasts = await db.medicationApplication.groupBy({
    by: ["treatmentId"],
    where: { studentId, deletedAt: null },
    _max: { localDate: true },
  });
  const lastBy = new Map(lasts.map((l) => [l.treatmentId, l._max.localDate]));
  return treatments.map((t) => treatmentDTO(t, today, lastBy.get(t.id) ?? null));
}

export async function getTreatmentDetail(studentId: string, treatmentId: string, now = new Date()) {
  const { today } = await clock(studentId, now);
  const t = await db.medicationTreatment.findFirst({
    where: { id: treatmentId, studentId },
    include: { prescriptionVersions: { orderBy: { version: "desc" } } },
  });
  if (!t) throw new HttpError(404, "TREATMENT_NOT_FOUND", "Tratamento não encontrado.");
  const last = await db.medicationApplication.aggregate({
    where: { studentId, treatmentId, deletedAt: null },
    _max: { localDate: true },
  });
  return {
    ...treatmentDTO(t, today, last._max.localDate ?? null),
    versions: t.prescriptionVersions.map(versionDTO),
  };
}

function doseLabelFrom(doseMg: number | null): string {
  return doseMg === null ? "Conforme receita" : `${doseMg.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} mg`;
}

async function syncReminder(
  studentId: string,
  userId: string,
  treatmentId: string,
  oldReminderId: string | null,
  p: Pick<PrescriptionInput, "scheduleType" | "weekday" | "timeOfDay">,
  showMedicationOnLock: boolean,
  medicationName: string,
): Promise<string | null> {
  if (oldReminderId) {
    try {
      await deleteRoutineReminder(studentId, oldReminderId);
    } catch {
      /* lembrete antigo já removido */
    }
  }
  // Só agendas semanal/diária geram lembrete automático. A agenda do calendário vale para todas.
  if (p.scheduleType === "EVERY_N_DAYS") return null;
  const reminder = await createRoutineReminder(userId, studentId, {
    activityType: "MEDICATION",
    title: showMedicationOnLock ? `Lembrete: ${medicationName}` : NEUTRAL_REMINDER.title,
    message: showMedicationOnLock ? "Hora do seu registro de aplicação." : NEUTRAL_REMINDER.message,
    scheduleMode: "FIXED_TIMES",
    times: [p.timeOfDay],
    daysOfWeek: p.scheduleType === "WEEKLY" && p.weekday !== null ? [p.weekday] : undefined,
    recurrence: p.scheduleType === "WEEKLY" ? "WEEKLY" : "DAILY",
  });
  await db.medicationTreatment.update({ where: { id: treatmentId }, data: { reminderId: reminder.id } });
  return reminder.id;
}

export async function createTreatment(studentId: string, userId: string, input: CreateTreatmentInput) {
  if (isBlockedProduct(input.medicationName)) {
    throw new HttpError(
      400,
      "PRODUCT_NOT_ALLOWED",
      "Este produto não tem registro na Anvisa ou é manipulado. Fale com seu médico antes de usar.",
    );
  }
  const { prescription: p } = input;
  const created = await db.$transaction(async (tx) => {
    const t = await tx.medicationTreatment.create({
      data: {
        studentId,
        productName: input.medicationName,
        activeIngredient: input.activeIngredient,
        manufacturer: input.manufacturer,
        presentation: input.presentation,
        concentrationMgPerMl: input.concentrationMgPerMl,
        doseLabel: doseLabelFrom(p.prescribedDoseMg),
        frequency: p.scheduleType === "DAILY" ? "DAILY" : "WEEKLY",
        dayOfWeek: p.scheduleType === "WEEKLY" ? p.weekday : null,
        reminderTime: p.timeOfDay,
        prescriber: p.prescriberName,
        nextVisitDate: input.nextVisitDate,
        notes: input.notes,
        startedAt: new Date(`${input.startedOn}T12:00:00.000Z`),
      },
    });
    const v = await tx.healthPrescriptionVersion.create({
      data: {
        treatmentId: t.id,
        studentId,
        version: 1,
        prescribedDoseMg: p.prescribedDoseMg,
        prescribedVolumeMl: p.prescribedVolumeMl,
        scheduleType: p.scheduleType,
        intervalDays: p.intervalDays,
        weekday: p.weekday,
        timeOfDay: p.timeOfDay,
        effectiveFrom: p.effectiveFrom,
        source: "USER_INFORMED",
        prescriberName: p.prescriberName,
        notes: p.notes,
        createdByUserId: userId,
      },
    });
    await revise(tx, studentId, userId, "TREATMENT", t.id, "CREATE", null, snap(t));
    await revise(tx, studentId, userId, "PRESCRIPTION_VERSION", v.id, "CREATE", null, snap(v));
    return t;
  });
  const profile = await getProfile(studentId);
  await syncReminder(studentId, userId, created.id, null, p, profile.showMedicationOnLock, input.medicationName);
  return getTreatmentDetail(studentId, created.id);
}

export async function updateTreatment(
  studentId: string,
  userId: string,
  treatmentId: string,
  input: UpdateTreatmentInput,
) {
  const before = await db.medicationTreatment.findFirst({ where: { id: treatmentId, studentId } });
  if (!before) throw new HttpError(404, "TREATMENT_NOT_FOUND", "Tratamento não encontrado.");
  const data: Prisma.MedicationTreatmentUpdateInput = {};
  if (input.activeIngredient !== undefined) data.activeIngredient = input.activeIngredient;
  if (input.manufacturer !== undefined) data.manufacturer = input.manufacturer;
  if (input.presentation !== undefined) data.presentation = input.presentation;
  if (input.concentrationMgPerMl !== undefined) data.concentrationMgPerMl = input.concentrationMgPerMl;
  if (input.nextVisitDate !== undefined) data.nextVisitDate = input.nextVisitDate;
  if (input.prescriber !== undefined) data.prescriber = input.prescriber;
  if (input.notes !== undefined) data.notes = input.notes;
  const now = new Date();
  if (input.status === "PAUSED") {
    data.pausedAt = now;
  } else if (input.status === "ACTIVE") {
    data.pausedAt = null;
    data.active = true;
    data.endedAt = null;
  } else if (input.status === "ENDED") {
    data.active = false;
    data.endedAt = now;
    data.pausedAt = null;
  }
  await db.$transaction(async (tx) => {
    const after = await tx.medicationTreatment.update({ where: { id: treatmentId }, data });
    await revise(tx, studentId, userId, "TREATMENT", treatmentId, "UPDATE", snap(before), snap(after));
  });
  if (input.status === "ENDED" || input.status === "PAUSED") {
    if (before.reminderId) {
      try {
        await deleteRoutineReminder(studentId, before.reminderId);
      } catch {
        /* já removido */
      }
      await db.medicationTreatment.update({ where: { id: treatmentId }, data: { reminderId: null } });
    }
  }
  return getTreatmentDetail(studentId, treatmentId);
}

/**
 * Atualizar a prescrição NÃO edita a versão anterior: cria uma nova, fecha a vigência da antiga
 * e preserva as aplicações já ligadas a ela.
 */
export async function addPrescriptionVersion(
  studentId: string,
  userId: string,
  treatmentId: string,
  p: PrescriptionInput,
) {
  const t = await db.medicationTreatment.findFirst({
    where: { id: treatmentId, studentId },
    include: { prescriptionVersions: { orderBy: { version: "desc" }, take: 1 } },
  });
  if (!t) throw new HttpError(404, "TREATMENT_NOT_FOUND", "Tratamento não encontrado.");
  const last = t.prescriptionVersions[0] ?? null;
  if (last && p.effectiveFrom <= last.effectiveFrom) {
    throw new HttpError(
      400,
      "VERSION_DATE_INVALID",
      "A nova vigência precisa começar depois da vigência anterior.",
    );
  }
  await db.$transaction(async (tx) => {
    if (last) {
      const closed = await tx.healthPrescriptionVersion.update({
        where: { id: last.id },
        data: { effectiveTo: addDaysToLocalDate(p.effectiveFrom, -1) },
      });
      await revise(tx, studentId, userId, "PRESCRIPTION_VERSION", last.id, "UPDATE", snap(last), snap(closed));
    }
    const v = await tx.healthPrescriptionVersion.create({
      data: {
        treatmentId,
        studentId,
        version: (last?.version ?? 0) + 1,
        prescribedDoseMg: p.prescribedDoseMg,
        prescribedVolumeMl: p.prescribedVolumeMl,
        scheduleType: p.scheduleType,
        intervalDays: p.intervalDays,
        weekday: p.weekday,
        timeOfDay: p.timeOfDay,
        effectiveFrom: p.effectiveFrom,
        source: "USER_INFORMED",
        prescriberName: p.prescriberName,
        notes: p.notes,
        createdByUserId: userId,
      },
    });
    await tx.medicationTreatment.update({
      where: { id: treatmentId },
      data: {
        doseLabel: doseLabelFrom(p.prescribedDoseMg),
        frequency: p.scheduleType === "DAILY" ? "DAILY" : "WEEKLY",
        dayOfWeek: p.scheduleType === "WEEKLY" ? p.weekday : null,
        reminderTime: p.timeOfDay,
        prescriber: p.prescriberName ?? t.prescriber,
      },
    });
    await revise(tx, studentId, userId, "PRESCRIPTION_VERSION", v.id, "CREATE", null, snap(v));
  });
  if (deriveTreatmentStatus(t) === "ACTIVE") {
    const profile = await getProfile(studentId);
    await syncReminder(studentId, userId, treatmentId, t.reminderId, p, profile.showMedicationOnLock, t.productName);
  }
  return getTreatmentDetail(studentId, treatmentId);
}

// ─── Aplicações ──────────────────────────────────────────────────

function applicationDTO(a: Prisma.MedicationApplicationGetPayload<object>) {
  return {
    id: a.id,
    treatmentId: a.treatmentId,
    localDate: a.localDate,
    localTime: a.localTime,
    doseMg: num(a.doseMg),
    volumeMl: num(a.volumeMl),
    site: a.site,
    siteNotes: a.siteNotes,
    lotNumber: a.lotNumber,
    expiresOn: a.expiresOn,
    inventoryLotId: a.inventoryLotId,
    prescriptionVersionId: a.prescriptionVersionId,
    divergenceNote: a.divergenceNote,
    notes: a.notes,
    doseLabel: a.doseLabel,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}
export type ApplicationDTO = ReturnType<typeof applicationDTO>;

export async function getApplication(studentId: string, applicationId: string) {
  const a = await db.medicationApplication.findFirst({ where: { id: applicationId, studentId, deletedAt: null } });
  if (!a) throw new HttpError(404, "APPLICATION_NOT_FOUND", "Registro não encontrado.");
  return applicationDTO(a);
}

export async function listApplications(
  studentId: string,
  opts: { treatmentId?: string; from?: string; to?: string; take?: number; cursor?: string } = {},
) {
  const take = Math.min(Math.max(opts.take ?? 30, 1), 100);
  const rows = await db.medicationApplication.findMany({
    where: {
      studentId,
      deletedAt: null,
      ...(opts.treatmentId ? { treatmentId: opts.treatmentId } : {}),
      ...(opts.from || opts.to
        ? { localDate: { ...(opts.from ? { gte: opts.from } : {}), ...(opts.to ? { lte: opts.to } : {}) } }
        : {}),
    },
    orderBy: [{ localDate: "desc" }, { localTime: "desc" }, { id: "desc" }],
    take: take + 1,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
  });
  const page = rows.slice(0, take);
  return {
    items: page.map(applicationDTO),
    nextCursor: rows.length > take ? page[page.length - 1].id : null,
  };
}

export async function createApplication(
  studentId: string,
  userId: string,
  input: ApplicationInput,
): Promise<{ application: ApplicationDTO; warnings: string[] }> {
  const { today } = await clock(studentId);
  const treatment = await db.medicationTreatment.findFirst({
    where: { id: input.treatmentId, studentId },
    include: { prescriptionVersions: true },
  });
  if (!treatment) throw new HttpError(404, "TREATMENT_NOT_FOUND", "Tratamento não encontrado.");
  // Registro histórico é permitido (data passada), mas não se registra aplicação no futuro.
  if (input.localDate > today) {
    throw new HttpError(400, "FUTURE_DATE", "Registre apenas aplicações que já aconteceram.");
  }

  if (input.clientMutationId) {
    const same = await db.medicationApplication.findUnique({
      where: { clientMutationId: input.clientMutationId },
    });
    if (same && same.studentId === studentId) {
      return { application: applicationDTO(same), warnings: [] };
    }
  }
  const duplicate = await db.medicationApplication.findFirst({
    where: {
      studentId,
      treatmentId: input.treatmentId,
      deletedAt: null,
      localDate: input.localDate,
      ...(input.localTime ? { localTime: input.localTime } : {}),
    },
  });
  if (duplicate && (input.localTime === null || duplicate.localTime === input.localTime)) {
    throw new HttpError(
      409,
      "DUPLICATE_APPLICATION",
      "Já existe um registro para esta data e horário. Abra o registro existente para corrigir.",
    );
  }

  const warnings: string[] = [];
  const version = versionOnDate(treatment.prescriptionVersions, input.localDate);
  const divergence = divergenceNote({
    doseMg: input.doseMg,
    volumeMl: input.volumeMl,
    prescribedDoseMg: num(version?.prescribedDoseMg),
    prescribedVolumeMl: num(version?.prescribedVolumeMl),
  });
  if (divergence) warnings.push(divergence);

  if (treatment.frequency === "WEEKLY") {
    const gap = MIN_WEEKLY_GAP_DAYS - 1;
    const close = await db.medicationApplication.findFirst({
      where: {
        studentId,
        treatmentId: input.treatmentId,
        deletedAt: null,
        localDate: {
          gte: addDaysToLocalDate(input.localDate, -gap),
          lte: addDaysToLocalDate(input.localDate, gap),
        },
      },
    });
    if (close) {
      warnings.push(
        "Já havia uma aplicação registrada perto desta data. Vale conferir com seu médico ou farmacêutico.",
      );
    }
  }

  // Consumo de estoque: só com lote do próprio aluno, confirmado pelo usuário e com saldo.
  let stockLotId: string | null = null;
  let stockQuantity = 0;
  if (input.stock) {
    const lot = await db.healthInventoryLot.findFirst({
      where: { id: input.stock.lotId, studentId, archivedAt: null },
      include: { movements: true },
    });
    if (!lot) throw new HttpError(404, "LOT_NOT_FOUND", "Lote não encontrado.");
    if (lot.treatmentId && lot.treatmentId !== treatment.id) {
      throw new HttpError(409, "LOT_INCOMPATIBLE", "Este lote pertence a outro tratamento.");
    }
    const balance = lotBalance(lot.movements.map((m) => ({ quantity: Number(m.quantity) })));
    if (input.stock.quantity > balance) {
      warnings.push("O saldo do lote é menor que a quantidade informada: o estoque não foi alterado.");
    } else {
      stockLotId = lot.id;
      stockQuantity = input.stock.quantity;
    }
  }

  const created = await db.$transaction(async (tx) => {
    const a = await tx.medicationApplication.create({
      data: {
        studentId,
        treatmentId: treatment.id,
        localDate: input.localDate,
        localTime: input.localTime,
        site: input.site,
        siteNotes: input.siteNotes,
        doseLabel: doseLabelFrom(input.doseMg),
        doseMg: input.doseMg,
        volumeMl: input.volumeMl,
        lotNumber: input.lotNumber,
        expiresOn: input.expiresOn,
        notes: input.notes,
        divergenceNote: divergence,
        prescriptionVersionId: version?.id ?? null,
        inventoryLotId: stockLotId,
        clientMutationId: input.clientMutationId,
      },
    });
    if (stockLotId) {
      await tx.healthInventoryMovement.create({
        data: {
          lotId: stockLotId,
          studentId,
          type: "CONSUMPTION",
          quantity: -stockQuantity,
          applicationId: a.id,
          reason: "Consumo confirmado ao registrar aplicação",
          actorUserId: userId,
        },
      });
    }
    await revise(tx, studentId, userId, "APPLICATION", a.id, "CREATE", null, snap(a));
    return a;
  });
  return { application: applicationDTO(created), warnings };
}

export async function updateApplication(
  studentId: string,
  userId: string,
  applicationId: string,
  patch: Partial<
    Pick<ApplicationInput, "localDate" | "localTime" | "doseMg" | "volumeMl" | "site" | "siteNotes" | "lotNumber" | "expiresOn" | "notes">
  >,
) {
  const { today } = await clock(studentId);
  const before = await db.medicationApplication.findFirst({
    where: { id: applicationId, studentId, deletedAt: null },
    include: { treatment: { include: { prescriptionVersions: true } } },
  });
  if (!before) throw new HttpError(404, "APPLICATION_NOT_FOUND", "Registro não encontrado.");
  if (patch.localDate && patch.localDate > today) {
    throw new HttpError(400, "FUTURE_DATE", "Registre apenas aplicações que já aconteceram.");
  }
  const date = patch.localDate ?? before.localDate;
  const version = versionOnDate(before.treatment.prescriptionVersions, date);
  const doseMg = patch.doseMg !== undefined ? patch.doseMg : num(before.doseMg);
  const volumeMl = patch.volumeMl !== undefined ? patch.volumeMl : num(before.volumeMl);
  const divergence = divergenceNote({
    doseMg,
    volumeMl,
    prescribedDoseMg: num(version?.prescribedDoseMg),
    prescribedVolumeMl: num(version?.prescribedVolumeMl),
  });
  const updated = await db.$transaction(async (tx) => {
    const after = await tx.medicationApplication.update({
      where: { id: applicationId },
      data: {
        ...(patch.localDate !== undefined ? { localDate: patch.localDate } : {}),
        ...(patch.localTime !== undefined ? { localTime: patch.localTime } : {}),
        ...(patch.site !== undefined ? { site: patch.site } : {}),
        ...(patch.siteNotes !== undefined ? { siteNotes: patch.siteNotes } : {}),
        ...(patch.lotNumber !== undefined ? { lotNumber: patch.lotNumber } : {}),
        ...(patch.expiresOn !== undefined ? { expiresOn: patch.expiresOn } : {}),
        ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
        doseMg,
        volumeMl,
        doseLabel: doseLabelFrom(doseMg),
        divergenceNote: divergence,
        prescriptionVersionId: version?.id ?? null,
      },
    });
    const { treatment: _t, ...beforeRow } = before;
    void _t;
    await revise(tx, studentId, userId, "APPLICATION", applicationId, "UPDATE", snap(beforeRow), snap(after));
    return after;
  });
  return applicationDTO(updated);
}

export async function deleteApplication(studentId: string, userId: string, applicationId: string) {
  const before = await db.medicationApplication.findFirst({
    where: { id: applicationId, studentId, deletedAt: null },
    include: { inventoryMovements: true },
  });
  if (!before) throw new HttpError(404, "APPLICATION_NOT_FOUND", "Registro não encontrado.");
  await db.$transaction(async (tx) => {
    await tx.medicationApplication.update({ where: { id: applicationId }, data: { deletedAt: new Date() } });
    // O consumo confirmado é estornado por uma correção explícita (o histórico fica íntegro).
    for (const m of before.inventoryMovements.filter((x) => x.type === "CONSUMPTION")) {
      await tx.healthInventoryMovement.create({
        data: {
          lotId: m.lotId,
          studentId,
          type: "CORRECTION",
          quantity: Math.abs(Number(m.quantity)),
          applicationId,
          reason: "Registro de aplicação removido",
          actorUserId: userId,
        },
      });
    }
    const { inventoryMovements: _m, ...row } = before;
    void _m;
    await revise(tx, studentId, userId, "APPLICATION", applicationId, "DELETE", snap(row), null);
  });
}

// ─── Check-in diário ─────────────────────────────────────────────

function checkInDTO(c: Prisma.HealthDailyCheckInGetPayload<object>) {
  return {
    id: c.id,
    localDate: c.localDate,
    appetite: c.appetite,
    energy: c.energy,
    sleep: c.sleep,
    wellbeing: c.wellbeing,
    satiety: c.satiety,
    trainingReadiness: c.trainingReadiness,
    mealQuality: c.mealQuality,
    bowel: c.bowel,
    noSymptoms: c.noSymptoms,
    symptoms: c.symptoms,
    notes: c.notes,
    updatedAt: c.updatedAt.toISOString(),
  };
}
export type CheckInDTO = ReturnType<typeof checkInDTO>;

export async function getCheckIn(studentId: string, localDate: string) {
  const c = await db.healthDailyCheckIn.findUnique({
    where: { studentId_localDate: { studentId, localDate } },
  });
  return c ? checkInDTO(c) : null;
}

export async function listCheckIns(studentId: string, from: string, to: string) {
  const rows = await db.healthDailyCheckIn.findMany({
    where: { studentId, localDate: { gte: from, lte: to } },
    orderBy: { localDate: "asc" },
  });
  return rows.map(checkInDTO);
}

export async function upsertCheckIn(studentId: string, userId: string, input: CheckInInput) {
  const { today } = await clock(studentId);
  if (input.localDate > today) {
    throw new HttpError(400, "FUTURE_DATE", "Não é possível registrar o check-in de um dia futuro.");
  }
  const data = {
    appetite: input.appetite,
    energy: input.energy,
    sleep: input.sleep,
    wellbeing: input.wellbeing,
    satiety: input.satiety,
    trainingReadiness: input.trainingReadiness,
    mealQuality: input.mealQuality,
    bowel: input.bowel,
    noSymptoms: input.noSymptoms,
    symptoms: input.symptoms,
    notes: input.notes,
  };
  const saved = await db.$transaction(async (tx) => {
    // Só o dia informado é gravado: outros dias nunca são sobrescritos.
    const before = await tx.healthDailyCheckIn.findUnique({
      where: { studentId_localDate: { studentId, localDate: input.localDate } },
    });
    const after = await tx.healthDailyCheckIn.upsert({
      where: { studentId_localDate: { studentId, localDate: input.localDate } },
      create: { studentId, localDate: input.localDate, ...data },
      update: data,
    });
    await revise(tx, studentId, userId, "CHECKIN", after.id, before ? "UPDATE" : "CREATE", snap(before), snap(after));
    return after;
  });
  return checkInDTO(saved);
}

// ─── Sintomas ────────────────────────────────────────────────────

function symptomDTO(s: Prisma.HealthSymptomRecordGetPayload<object>) {
  return {
    id: s.id,
    symptomCode: s.symptomCode,
    customLabel: s.customLabel,
    intensity: s.intensity,
    occurredAt: s.occurredAt.toISOString(),
    localDate: s.localDate,
    durationMinutes: s.durationMinutes,
    impactActivities: s.impactActivities,
    impactEating: s.impactEating,
    notes: s.notes,
  };
}
export type SymptomDTO = ReturnType<typeof symptomDTO>;

function toInstant(localDate: string, localTime: string | null, timezone: string): Date {
  // Combina data e hora locais do aluno; sem hora, usa o meio-dia local.
  const time = localTime ?? "12:00";
  const guess = new Date(`${localDate}T${time}:00.000Z`);
  const shown = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(guess);
  const get = (t: string) => Number(shown.find((p) => p.type === t)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"));
  return new Date(guess.getTime() - (asUtc - guess.getTime()));
}

export async function listSymptoms(studentId: string, from: string, to: string) {
  const rows = await db.healthSymptomRecord.findMany({
    where: { studentId, deletedAt: null, localDate: { gte: from, lte: to } },
    orderBy: [{ localDate: "desc" }, { occurredAt: "desc" }],
    take: 500,
  });
  const items = rows.map(symptomDTO);
  return { items, showSafetyNotice: needsSafetyNotice(items) };
}

export async function createSymptom(studentId: string, userId: string, input: SymptomInput) {
  const { timezone, today } = await clock(studentId);
  if (input.localDate > today) {
    throw new HttpError(400, "FUTURE_DATE", "Registre apenas sintomas que já aconteceram.");
  }
  const created = await db.$transaction(async (tx) => {
    const s = await tx.healthSymptomRecord.create({
      data: {
        studentId,
        symptomCode: input.symptomCode,
        customLabel: input.symptomCode === "OTHER" ? input.customLabel : null,
        intensity: input.intensity,
        localDate: input.localDate,
        occurredAt: toInstant(input.localDate, input.localTime, timezone),
        durationMinutes: input.durationMinutes,
        impactActivities: input.impactActivities,
        impactEating: input.impactEating,
        notes: input.notes,
      },
    });
    await revise(tx, studentId, userId, "SYMPTOM", s.id, "CREATE", null, snap(s));
    return s;
  });
  return symptomDTO(created);
}

export async function createSymptomReport(studentId: string, userId: string, items: SymptomInput[]) {
  const out = [];
  for (const item of items) out.push(await createSymptom(studentId, userId, item));
  return out;
}

export async function updateSymptom(
  studentId: string,
  userId: string,
  symptomId: string,
  input: SymptomInput,
) {
  const { timezone } = await clock(studentId);
  const before = await db.healthSymptomRecord.findFirst({ where: { id: symptomId, studentId, deletedAt: null } });
  if (!before) throw new HttpError(404, "SYMPTOM_NOT_FOUND", "Registro não encontrado.");
  const updated = await db.$transaction(async (tx) => {
    const after = await tx.healthSymptomRecord.update({
      where: { id: symptomId },
      data: {
        symptomCode: input.symptomCode,
        customLabel: input.symptomCode === "OTHER" ? input.customLabel : null,
        intensity: input.intensity,
        localDate: input.localDate,
        occurredAt: toInstant(input.localDate, input.localTime, timezone),
        durationMinutes: input.durationMinutes,
        impactActivities: input.impactActivities,
        impactEating: input.impactEating,
        notes: input.notes,
      },
    });
    await revise(tx, studentId, userId, "SYMPTOM", symptomId, "UPDATE", snap(before), snap(after));
    return after;
  });
  return symptomDTO(updated);
}

export async function deleteSymptom(studentId: string, userId: string, symptomId: string) {
  const before = await db.healthSymptomRecord.findFirst({ where: { id: symptomId, studentId, deletedAt: null } });
  if (!before) throw new HttpError(404, "SYMPTOM_NOT_FOUND", "Registro não encontrado.");
  await db.$transaction(async (tx) => {
    await tx.healthSymptomRecord.update({ where: { id: symptomId }, data: { deletedAt: new Date() } });
    await revise(tx, studentId, userId, "SYMPTOM", symptomId, "DELETE", snap(before), null);
  });
}

// ─── Consultas e calendário ──────────────────────────────────────

function appointmentDTO(a: Prisma.HealthAppointmentGetPayload<object>) {
  return {
    id: a.id,
    kind: a.kind,
    title: a.title,
    localDate: a.localDate,
    localTime: a.localTime,
    professionalName: a.professionalName,
    location: a.location,
    notes: a.notes,
    status: a.status,
  };
}
export type AppointmentDTO = ReturnType<typeof appointmentDTO>;

export async function listAppointments(studentId: string, from: string, to: string) {
  const rows = await db.healthAppointment.findMany({
    where: { studentId, localDate: { gte: from, lte: to } },
    orderBy: [{ localDate: "asc" }, { localTime: "asc" }],
    take: 300,
  });
  return rows.map(appointmentDTO);
}

export async function createAppointment(studentId: string, userId: string, input: AppointmentInput) {
  const created = await db.$transaction(async (tx) => {
    const a = await tx.healthAppointment.create({
      data: {
        studentId,
        kind: input.kind,
        title: input.title,
        localDate: input.localDate,
        localTime: input.localTime,
        professionalName: input.professionalName,
        location: input.location,
        notes: input.notes,
      },
    });
    await revise(tx, studentId, userId, "APPOINTMENT", a.id, "CREATE", null, snap(a));
    return a;
  });
  return appointmentDTO(created);
}

export async function updateAppointment(
  studentId: string,
  userId: string,
  appointmentId: string,
  input: AppointmentInput,
) {
  const before = await db.healthAppointment.findFirst({ where: { id: appointmentId, studentId } });
  if (!before) throw new HttpError(404, "APPOINTMENT_NOT_FOUND", "Compromisso não encontrado.");
  const updated = await db.$transaction(async (tx) => {
    const after = await tx.healthAppointment.update({
      where: { id: appointmentId },
      data: {
        kind: input.kind,
        title: input.title,
        localDate: input.localDate,
        localTime: input.localTime,
        professionalName: input.professionalName,
        location: input.location,
        notes: input.notes,
        status: input.status ?? before.status,
      },
    });
    await revise(tx, studentId, userId, "APPOINTMENT", appointmentId, "UPDATE", snap(before), snap(after));
    return after;
  });
  return appointmentDTO(updated);
}

export interface CalendarEvent {
  id: string;
  date: string;
  time: string | null;
  type: "APPLICATION_SCHEDULED" | "APPLICATION_REGISTERED" | "APPLICATION_UNCONFIRMED" | "APPOINTMENT";
  title: string;
  subtitle: string | null;
  state: "REGISTERED" | "SCHEDULED" | "UNCONFIRMED" | "COMMITMENT" | "DONE" | "CANCELED";
  refType: "APPLICATION" | "APPOINTMENT" | "TREATMENT" | "CLINIC";
  refId: string;
}

/**
 * Calendário: agenda prescrita (computada, nunca gravada como aplicação), aplicações
 * registradas e compromissos. Datas passadas sem registro aparecem como "sem confirmação".
 */
export async function getCalendar(studentId: string, from: string, to: string, now = new Date()) {
  const { today } = await clock(studentId, now);
  const [treatments, applications, appointments, clinicAppts] = await Promise.all([
    db.medicationTreatment.findMany({
      where: { studentId },
      include: { prescriptionVersions: { orderBy: { version: "asc" } } },
    }),
    db.medicationApplication.findMany({
      where: { studentId, deletedAt: null, localDate: { gte: from, lte: to } },
    }),
    listAppointments(studentId, from, to),
    // Agenda das clínicas (módulo existente) também aparece no calendário do paciente.
    db.clinicAppointment.findMany({
      where: {
        studentId,
        startsAt: { gte: new Date(`${addDaysToLocalDate(from, -1)}T00:00:00Z`), lte: new Date(`${addDaysToLocalDate(to, 1)}T23:59:59Z`) },
      },
      include: { organization: { select: { name: true } } },
    }),
  ]);
  const events: CalendarEvent[] = [];
  const registeredKey = new Set(applications.map((a) => `${a.treatmentId}|${a.localDate}`));

  for (const a of applications) {
    const t = treatments.find((x) => x.id === a.treatmentId);
    events.push({
      id: `app-${a.id}`,
      date: a.localDate,
      time: a.localTime,
      type: "APPLICATION_REGISTERED",
      title: "Aplicação registrada",
      subtitle: t?.productName ?? null,
      state: "REGISTERED",
      refType: "APPLICATION",
      refId: a.id,
    });
  }
  for (const t of treatments) {
    if (deriveTreatmentStatus(t) !== "ACTIVE") continue;
    const versions: ScheduleVersion[] = t.prescriptionVersions.map((v) => ({
      scheduleType: v.scheduleType,
      intervalDays: v.intervalDays,
      weekday: v.weekday,
      timeOfDay: v.timeOfDay,
      effectiveFrom: v.effectiveFrom,
      effectiveTo: v.effectiveTo,
    }));
    for (const s of scheduledDatesInRange(versions, from, to)) {
      const state = scheduledState(s.date, today, registeredKey.has(`${t.id}|${s.date}`));
      if (state === "REGISTERED") continue; // já aparece como registrada
      events.push({
        id: `sched-${t.id}-${s.date}`,
        date: s.date,
        time: s.time,
        type: state === "UNCONFIRMED" ? "APPLICATION_UNCONFIRMED" : "APPLICATION_SCHEDULED",
        title: state === "UNCONFIRMED" ? "Aplicação sem confirmação" : "Aplicação agendada",
        subtitle: t.productName,
        state,
        refType: "TREATMENT",
        refId: t.id,
      });
    }
  }
  for (const a of appointments) {
    events.push({
      id: `appt-${a.id}`,
      date: a.localDate,
      time: a.localTime,
      type: "APPOINTMENT",
      title: a.title,
      subtitle: a.professionalName,
      state: a.status === "DONE" ? "DONE" : a.status === "CANCELED" ? "CANCELED" : "COMMITMENT",
      refType: "APPOINTMENT",
      refId: a.id,
    });
  }
  const { timezone } = await clock(studentId, now);
  for (const c of clinicAppts) {
    const date = formatLocalDate(c.startsAt, timezone);
    if (date < from || date > to) continue;
    events.push({
      id: `clinic-${c.id}`,
      date,
      time: new Intl.DateTimeFormat("pt-BR", { timeZone: timezone, hour: "2-digit", minute: "2-digit" }).format(c.startsAt),
      type: "APPOINTMENT",
      title: c.appointmentType === "ASSESSMENT" ? "Avaliação na clínica" : c.appointmentType === "FOLLOW_UP" ? "Retorno na clínica" : "Consulta na clínica",
      subtitle: c.organization.name,
      state: c.status === "COMPLETED" ? "DONE" : c.status === "CANCELLED" ? "CANCELED" : "COMMITMENT",
      refType: "CLINIC",
      refId: c.id,
    });
  }
  events.sort((x, y) => (x.date + (x.time ?? "99:99")).localeCompare(y.date + (y.time ?? "99:99")));
  return { today, events };
}

// ─── Estoque ─────────────────────────────────────────────────────

export async function getInventory(studentId: string, now = new Date()) {
  const { today } = await clock(studentId, now);
  const [lots, prefs] = await Promise.all([
    db.healthInventoryLot.findMany({
      where: { studentId, archivedAt: null },
      orderBy: [{ expiresOn: "asc" }, { createdAt: "desc" }],
      include: { movements: { orderBy: { createdAt: "desc" } } },
    }),
    db.healthNotificationPreference.findUnique({ where: { studentId } }),
  ]);
  const dto = lots.map((l) => {
    const balance = lotBalance(l.movements.map((m) => ({ quantity: Number(m.quantity) })));
    return {
      id: l.id,
      treatmentId: l.treatmentId,
      medicationName: l.medicationName,
      presentation: l.presentation,
      stockUnit: l.stockUnit,
      quantityPurchased: Number(l.quantityPurchased),
      balance,
      boxes: l.boxes,
      devices: l.devices,
      lotNumber: l.lotNumber,
      expiresOn: l.expiresOn,
      purchasedOn: l.purchasedOn,
      pricePaid: num(l.pricePaid),
      store: l.store,
      notes: l.notes,
      movements: l.movements.slice(0, 20).map((m) => ({
        id: m.id,
        type: m.type,
        quantity: Number(m.quantity),
        reason: m.reason,
        createdAt: m.createdAt.toISOString(),
      })),
    };
  });
  const threshold = prefs?.lowStockThreshold ?? 1;
  const alerts = stockAlerts(
    dto.map((l) => ({
      id: l.id,
      label: `${l.medicationName}${l.lotNumber ? ` · lote ${l.lotNumber}` : ""}`,
      balance: l.balance,
      expiresOn: l.expiresOn,
      stockUnit: l.stockUnit,
    })),
    today,
    threshold,
  );
  return { lots: dto, alerts, lowStockThreshold: threshold };
}

export async function createLot(studentId: string, userId: string, input: LotInput) {
  if (input.treatmentId) {
    const t = await db.medicationTreatment.findFirst({ where: { id: input.treatmentId, studentId } });
    if (!t) throw new HttpError(404, "TREATMENT_NOT_FOUND", "Tratamento não encontrado.");
  }
  const lot = await db.$transaction(async (tx) => {
    const l = await tx.healthInventoryLot.create({
      data: {
        studentId,
        treatmentId: input.treatmentId,
        medicationName: input.medicationName,
        presentation: input.presentation,
        stockUnit: input.stockUnit,
        quantityPurchased: input.quantityPurchased,
        boxes: input.boxes,
        devices: input.devices,
        lotNumber: input.lotNumber,
        expiresOn: input.expiresOn,
        purchasedOn: input.purchasedOn,
        pricePaid: input.pricePaid,
        store: input.store,
        notes: input.notes,
      },
    });
    await tx.healthInventoryMovement.create({
      data: {
        lotId: l.id,
        studentId,
        type: "ENTRY",
        quantity: input.quantityPurchased,
        reason: "Compra registrada",
        actorUserId: userId,
      },
    });
    await revise(tx, studentId, userId, "INVENTORY_LOT", l.id, "CREATE", null, snap(l));
    return l;
  });
  return lot.id;
}

export async function addMovement(studentId: string, userId: string, input: MovementInput) {
  const lot = await db.healthInventoryLot.findFirst({
    where: { id: input.lotId, studentId },
    include: { movements: true },
  });
  if (!lot) throw new HttpError(404, "LOT_NOT_FOUND", "Lote não encontrado.");
  // Descarte sempre diminui o saldo.
  const quantity = input.type === "DISCARD" ? -Math.abs(input.quantity) : input.quantity;
  const balance = lotBalance(lot.movements.map((m) => ({ quantity: Number(m.quantity) })));
  if (balance + quantity < 0) {
    throw new HttpError(409, "INSUFFICIENT_STOCK", "A quantidade é maior que o saldo do lote.");
  }
  await db.$transaction(async (tx) => {
    const m = await tx.healthInventoryMovement.create({
      data: {
        lotId: lot.id,
        studentId,
        type: input.type,
        quantity,
        reason: input.reason,
        actorUserId: userId,
      },
    });
    await revise(tx, studentId, userId, "INVENTORY_MOVEMENT", m.id, "CREATE", null, snap(m));
  });
}

// ─── Preferências de notificação ─────────────────────────────────

export async function getPreferences(studentId: string) {
  const [prefs, profile] = await Promise.all([
    db.healthNotificationPreference.upsert({
      where: { studentId },
      create: {
        studentId,
        enabledCategories: ["APPLICATION", "APPOINTMENT", "CHECKIN", "STOCK", "EXPIRY"],
      },
      update: {},
    }),
    getProfile(studentId),
  ]);
  return {
    enabledCategories: prefs.enabledCategories,
    leadMinutes: prefs.leadMinutes,
    checkInTime: prefs.checkInTime,
    lowStockThreshold: prefs.lowStockThreshold,
    showMedicationOnLock: profile.showMedicationOnLock,
  };
}

export async function setPreferences(studentId: string, input: PreferencesInput) {
  await db.$transaction([
    db.healthNotificationPreference.upsert({
      where: { studentId },
      create: {
        studentId,
        enabledCategories: input.enabledCategories,
        leadMinutes: input.leadMinutes,
        checkInTime: input.checkInTime,
        lowStockThreshold: input.lowStockThreshold,
      },
      update: {
        enabledCategories: input.enabledCategories,
        leadMinutes: input.leadMinutes,
        checkInTime: input.checkInTime,
        lowStockThreshold: input.lowStockThreshold,
      },
    }),
    db.healthProfile.upsert({
      where: { studentId },
      create: { studentId, showMedicationOnLock: input.showMedicationOnLock },
      update: { showMedicationOnLock: input.showMedicationOnLock },
    }),
  ]);
  return getPreferences(studentId);
}

// ─── Minha equipe (permissões) ───────────────────────────────────

export interface TeamMember {
  targetType: "TRAINER" | "NUTRITIONIST";
  targetId: string;
  name: string;
  roleLabel: string;
  options: ShareCategory[];
  granted: ShareCategory[];
}

export async function getTeam(studentId: string) {
  const [trainers, nutris, perms] = await Promise.all([
    db.trainerStudent.findMany({
      where: { studentId, status: "ACTIVE", trainer: { approvalStatus: "APPROVED" } },
      select: { trainerId: true, trainer: { select: { user: { select: { name: true } } } } },
    }),
    db.nutritionistPatient.findMany({
      where: { studentId, status: "ACTIVE", nutritionist: { approvalStatus: "APPROVED" } },
      select: { nutritionistId: true, nutritionist: { select: { user: { select: { name: true } } } } },
    }),
    db.healthDataPermission.findMany({ where: { studentId, granted: true } }),
  ]);
  const grantedFor = (type: string, id: string) =>
    (perms.find((p) => p.targetType === type && p.targetId === id)?.allowedCategories ??
      []) as ShareCategory[];
  const members: TeamMember[] = [
    ...trainers.map((t) => ({
      targetType: "TRAINER" as const,
      targetId: t.trainerId,
      name: t.trainer.user.name,
      roleLabel: "Personal trainer",
      options: ROLE_SHARE_OPTIONS.TRAINER,
      granted: grantedFor("TRAINER", t.trainerId),
    })),
    ...nutris.map((n) => ({
      targetType: "NUTRITIONIST" as const,
      targetId: n.nutritionistId,
      name: n.nutritionist.user.name,
      roleLabel: "Nutricionista",
      options: ROLE_SHARE_OPTIONS.NUTRITIONIST,
      granted: grantedFor("NUTRITIONIST", n.nutritionistId),
    })),
  ];
  const history = await db.healthConsentEvent.findMany({
    where: { studentId },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  return {
    members,
    // Médico, clínica, assessor de corrida e familiar ainda não têm vínculo no sistema.
    unavailableRoles: ["Médico", "Clínica", "Assessor de corrida", "Familiar autorizado"],
    history: history.map((h) => ({
      id: h.id,
      action: h.action,
      categories: h.categories,
      granteeUserId: h.granteeUserId,
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

export async function setSharing(
  studentId: string,
  actorUserId: string,
  targetType: "TRAINER" | "NUTRITIONIST",
  targetId: string,
  categories: ShareCategory[],
) {
  const team = await getTeam(studentId);
  const member = team.members.find((m) => m.targetType === targetType && m.targetId === targetId);
  if (!member) {
    throw new HttpError(404, "PROFESSIONAL_NOT_LINKED", "Profissional sem vínculo ativo com você.");
  }
  const allowed = new Set(member.options);
  const wanted = Array.from(new Set(categories));
  if (wanted.some((c) => !allowed.has(c))) {
    throw new HttpError(400, "CATEGORY_NOT_ALLOWED", "Categoria não disponível para este perfil.");
  }
  // Composição exige peso liberado (regra já existente no módulo de evolução corporal).
  if (wanted.includes("COMPOSITION") && !wanted.includes("WEIGHT")) wanted.push("WEIGHT");
  const before = await db.healthDataPermission.findUnique({
    where: { studentId_targetType_targetId: { studentId, targetType, targetId } },
  });
  const granted = wanted.length > 0;
  const perm = await db.healthDataPermission.upsert({
    where: { studentId_targetType_targetId: { studentId, targetType, targetId } },
    create: {
      studentId,
      targetType,
      targetId,
      allowedCategories: wanted,
      granted,
      revokedAt: granted ? null : new Date(),
    },
    update: { allowedCategories: wanted, granted, revokedAt: granted ? null : new Date() },
  });
  await db.healthConsentEvent.create({
    data: {
      studentId,
      grantId: perm.id,
      granteeUserId: `${targetType}:${targetId}`,
      action: !granted ? "REVOKED" : before?.granted ? "UPDATED" : "GRANTED",
      categories: wanted,
      actorUserId,
    },
  });
  return getTeam(studentId);
}

// ─── Visão geral (tela inicial) ──────────────────────────────────

export async function getOverview(studentId: string, now = new Date()) {
  const { today } = await clock(studentId, now);
  const [profile, treatments, applicationsCount, nextAppointment, todayCheckIn, inventory] = await Promise.all([
    getProfile(studentId),
    listTreatments(studentId, now),
    db.medicationApplication.count({ where: { studentId, deletedAt: null } }),
    db.healthAppointment.findFirst({
      where: { studentId, status: "SCHEDULED", localDate: { gte: today } },
      orderBy: [{ localDate: "asc" }, { localTime: "asc" }],
    }),
    getCheckIn(studentId, today),
    getInventory(studentId, now),
  ]);
  const stockByUnit = new Map<string, number>();
  for (const l of inventory.lots) {
    if (l.balance > 0) stockByUnit.set(l.stockUnit, (stockByUnit.get(l.stockUnit) ?? 0) + l.balance);
  }
  return {
    today,
    moduleEnabled: profile.moduleEnabled,
    treatments,
    applicationsCount,
    stock: Array.from(stockByUnit, ([unit, quantity]) => ({ unit, quantity })),
    stockAlerts: inventory.alerts,
    nextAppointment: nextAppointment ? appointmentDTO(nextAppointment) : null,
    todayCheckIn,
  };
}
export type OverviewDTO = Awaited<ReturnType<typeof getOverview>>;
