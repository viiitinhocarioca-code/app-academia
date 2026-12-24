import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { addDaysToLocalDate, formatLocalDate, getWeekDateRange, normalizeTimezone } from "@/lib/timezone";
import { HttpError, assertTrainerOwnsStudent } from "@/modules/tenant/guard";

/**
 * Visão do personal: atividades do aluno com vínculo ativo.
 * Exclui dados restritos pelo provedor (Strava), atividades ocultadas pelo aluno, duplicadas,
 * vinculadas (já aparecem na sessão de musculação/corrida) e excluídas. Rota só com permissão do aluno.
 */

export type TrainerViewer = { trainerId: string; userId: string; ipAddress?: string | null };

export type WeeklyActivitySummary = {
  weekStart: string;
  count: number;
  durationSeconds: number;
  distanceM: number;
  calories: number;
  byModality: Record<string, number>;
};

export async function getTrainerStudentActivities(
  viewer: TrainerViewer,
  studentId: string,
  opts: { days?: number },
) {
  const link = await assertTrainerOwnsStudent(viewer.trainerId, studentId, viewer.userId, viewer.ipAddress);
  if (link.status !== "ACTIVE") {
    throw new HttpError(403, "FORBIDDEN_TENANT_RESOURCE", "Acesso negado a aluno fora do seu ambiente.");
  }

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
    actorUserId: viewer.userId,
    trainerId: viewer.trainerId,
    action: "STUDENT_ACTIVITIES_VIEWED",
    entityType: "StudentProfile",
    entityId: studentId,
    metadata: { days, count: rows.length },
    ipAddress: viewer.ipAddress ?? null,
  });

  const items = rows.map((r) => ({
    ...r,
    routeJson: r.routeSharedWithProfessional ? r.routeJson : null,
    notes: null as string | null,
  }));

  const weeks = new Map<string, WeeklyActivitySummary>();
  for (const r of rows) {
    const weekStart = getWeekDateRange(r.localDate).startDate;
    const w =
      weeks.get(weekStart) ??
      { weekStart, count: 0, durationSeconds: 0, distanceM: 0, calories: 0, byModality: {} };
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
