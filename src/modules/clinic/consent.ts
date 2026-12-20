import { db } from "@/lib/db";
import { HttpError } from "@/modules/tenant/guard";
import { z } from "zod";

export const consentInput = z.object({
  organizationId: z.string().min(1),
  source: z.enum(["WorkoutPlan", "WorkoutSession", "RunningSession", "PhysicalAssessment", "MealPlan", "HydrationLog", "DailyCheckIn"]),
  recordId: z.string().min(1),
  enabled: z.boolean(),
});

type Input = z.infer<typeof consentInput>;

async function getPatient(actorUserId: string, organizationId: string) {
  const patient = await db.organizationPatient.findFirst({
    where: { organizationId, status: "ACTIVE", student: { userId: actorUserId } },
    select: { id: true, studentId: true },
  });
  if (!patient) throw new HttpError(403, "CLINIC_PATIENT_DENIED", "Vínculo de paciente indisponível.");
  return patient;
}

// Somente o paciente pode destinar um registro próprio a um atendimento.
// A equipe continua sujeita às permissões de categoria e de organização.
export async function listConsentOptions(actorUserId: string, organizationId: string) {
  const { id, studentId } = await getPatient(actorUserId, organizationId);
  const user = { isActive: true, orgMemberships: { some: { organizationId } } };
  const owned = { studentId, trainer: { user } };
  const [plans, sessions, runs, assessments, meals, water, checkins, active] = await Promise.all([
    db.workoutPlan.findMany({ where: { ...owned, isActive: true, status: "PUBLISHED" }, select: { id: true, name: true, startsAt: true }, orderBy: { startsAt: "desc" }, take: 30 }),
    db.workoutSession.findMany({ where: owned, select: { id: true, startedAt: true }, orderBy: { startedAt: "desc" }, take: 30 }),
    db.runningSession.findMany({ where: owned, select: { id: true, startedAt: true }, orderBy: { startedAt: "desc" }, take: 30 }),
    db.physicalAssessment.findMany({ where: { ...owned, status: "PUBLISHED" }, select: { id: true, assessmentDate: true }, orderBy: { assessmentDate: "desc" }, take: 30 }),
    db.mealPlan.findMany({ where: { studentId, nutritionist: { user }, status: "PUBLISHED" }, select: { id: true, name: true, updatedAt: true }, orderBy: { updatedAt: "desc" }, take: 30 }),
    db.hydrationLog.findMany({ where: { studentId, deletedAt: null }, select: { id: true, loggedAt: true }, orderBy: { loggedAt: "desc" }, take: 30 }),
    db.dailyCheckIn.findMany({ where: { studentId, shareWithTrainer: true }, select: { id: true, localDate: true }, orderBy: { localDate: "desc" }, take: 30 }),
    db.clinicRecordConsent.findMany({ where: { organizationPatientId: id, revokedAt: null } }),
  ]);
  const date = (d: Date) => d.toLocaleString("pt-BR", {timeZone:"America/Sao_Paulo"});
  const items: { source:string; recordId:string; label:string; enabled:boolean }[] = [];
  function add(source: Input["source"], recordId: string, label: string) {
    const enabled = active.some(a => a.source === source && a.recordId === recordId);
    items.push({ source, recordId, label, enabled });
  }
  plans.forEach(r => add("WorkoutPlan", r.id, "Ficha · " + r.name + " · " + date(r.startsAt)));
  sessions.forEach(r => add("WorkoutSession", r.id, "Treino · " + date(r.startedAt)));
  runs.forEach(r => add("RunningSession", r.id, "Corrida · " + date(r.startedAt)));
  assessments.forEach(r => add("PhysicalAssessment", r.id, "Avaliação · " + r.assessmentDate));
  meals.forEach(r => add("MealPlan", r.id, "Plano alimentar · " + r.name + " · " + date(r.updatedAt)));
  water.forEach(r => add("HydrationLog", r.id, "Hidratação · " + date(r.loggedAt)));
  checkins.forEach(r => add("DailyCheckIn", r.id, "Check-in · " + r.localDate));
  for (const a of active) {
    if (!items.some(i => i.source === a.source && i.recordId === a.recordId))
      items.push({ source: a.source, recordId: a.recordId, enabled: true, label: a.source + " · autorizado em " + date(a.confirmedAt) });
  }
  return items;
}

export async function setRecordConsent(actorUserId: string, raw: Input) {
  const { organizationId, source, recordId, enabled } = consentInput.parse(raw);
  const { id: organizationPatientId } = await getPatient(actorUserId, organizationId);
  const key = { organizationPatientId, source, recordId };
  if (enabled) {
    const items = await listConsentOptions(actorUserId, organizationId);
    if (!items.some(i => i.source === source && i.recordId === recordId && !i.enabled))
      throw new HttpError(403, "RECORD_NOT_AVAILABLE", "Registro indisponível para autorização.");
  }
  await db.$transaction(async tx => {
    if (enabled) {
      await tx.clinicRecordConsent.upsert({
        where: { organizationPatientId_source_recordId: key },
        create: key, update: { confirmedAt: new Date(), revokedAt: null },
      });
    } else {
      await tx.clinicRecordConsent.updateMany({ where: { ...key, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    await tx.auditLog.create({ data: {
      actorUserId, entityType: source, entityId: recordId, metadata: { organizationId },
      action: enabled ? "CLINIC_RECORD_AUTHORIZED" : "CLINIC_RECORD_REVOKED",
    } });
  });
}
