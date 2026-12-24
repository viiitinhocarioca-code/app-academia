import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { addDaysToLocalDate, formatLocalDate, getWeekDateRange, normalizeTimezone } from "@/lib/timezone";
import { HttpError, assertNutritionistOwnsPatient, assertTrainerOwnsStudent } from "@/modules/tenant/guard";

/**
 * Visão dos profissionais vinculados: atividades do aluno com vínculo ativo.
 * Exclui dados restritos pelo provedor (Strava), atividades ocultadas pelo aluno, duplicadas,
 * vinculadas (já aparecem na sessão de musculação/corrida) e excluídas. Observações nunca saem.
 * Personal vê a rota só com permissão do aluno; nutricionista nunca vê a rota.
 */

export type TrainerViewer = { trainerId: string; userId: string; ipAddress?: string | null };
export type NutritionistViewer = { nutritionistId: string; userId: string; ipAddress?: string | null };

export type WeeklyActivitySummary = {
  weekStart: string;
  count: number;
  durationSeconds: number;
  distanceM: number;
  calories: number;
  byModality: Record<string, number>;
};

const forbidden = () => new HttpError(403, "FORBIDDEN_TENANT_RESOURCE", "Acesso negado a aluno fora do seu ambiente.");

async function loadProfessionalView(
  studentId: string,
  opts: { days?: number; routeAllowed: boolean; audit: { actorUserId: string; trainerId?: string | null; role: string; ipAddress?: string | null } },
) {
  const days = Math.min(Math.max(opts.days ?? 28, 1), 120);
  const student = await db.studentProfile.findUniqueOrThrow({ where: { id: studentId }, select: { timezone: true } });
  const today = formatLocalDate(new Date(), normalizeTimezone(student.timezone));
  const from = addDaysToLocalDate(today, -(days - 1));

  const rows = await db.activitySession.findMany({
    where: {
      studentId,
      status: "ACTIVE",
      ownerOnly: false,
      hiddenFromProfessional: false,
      localDate: { gte: from, lte: today },
    },
    orderBy: { startedAt: "desc" },
  });

  await recordAuditLog({
    actorUserId: opts.audit.actorUserId,
    trainerId: opts.audit.trainerId ?? null,
    action: "STUDENT_ACTIVITIES_VIEWED",
    entityType: "StudentProfile",
    entityId: studentId,
    metadata: { days, count: rows.length, role: opts.audit.role },
    ipAddress: opts.audit.ipAddress ?? null,
  });

  const items = rows.map((r) => ({
    ...r,
    routeJson: opts.routeAllowed && r.routeSharedWithProfessional ? r.routeJson : null,
    notes: null as string | null,
  }));

  const weeks = new Map<string, WeeklyActivitySummary>();
  for (const r of rows) {
    const weekStart = getWeekDateRange(r.localDate).startDate;
    const w = weeks.get(weekStart) ?? { weekStart, count: 0, durationSeconds: 0, distanceM: 0, calories: 0, byModality: {} };
    w.count += 1;
    w.durationSeconds += r.durationSeconds ?? 0;
    w.distanceM += r.distanceM ?? 0;
    w.calories += r.calories ?? 0;
    w.byModality[r.modality] = (w.byModality[r.modality] ?? 0) + 1;
    weeks.set(weekStart, w);
  }
  const weekly = [...weeks.values()].sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  return { items, weekly };
}

export async function getTrainerStudentActivities(viewer: TrainerViewer, studentId: string, opts: { days?: number }) {
  const link = await assertTrainerOwnsStudent(viewer.trainerId, studentId, viewer.userId, viewer.ipAddress);
  if (link.status !== "ACTIVE") throw forbidden();
  return loadProfessionalView(studentId, {
    days: opts.days,
    routeAllowed: true,
    audit: { actorUserId: viewer.userId, trainerId: viewer.trainerId, role: "TRAINER", ipAddress: viewer.ipAddress },
  });
}

/** Nutricionista: calorias e resumo; nunca rota nem observações (decisão do usuário, 2026-12-24). */
export async function getNutritionistPatientActivities(
  viewer: NutritionistViewer,
  studentId: string,
  opts: { days?: number },
) {
  const link = await assertNutritionistOwnsPatient(viewer.nutritionistId, studentId, viewer.userId, viewer.ipAddress);
  if (link.status !== "ACTIVE") throw forbidden();
  return loadProfessionalView(studentId, {
    days: opts.days,
    routeAllowed: false,
    audit: { actorUserId: viewer.userId, role: "NUTRITIONIST", ipAddress: viewer.ipAddress },
  });
}
