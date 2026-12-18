import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import {
  addDaysToLocalDate,
  formatLocalDate,
  normalizeTimezone,
} from "@/lib/timezone";
import { assertTrainerOwnsStudent } from "@/modules/tenant/guard";

export type RetentionAlertCategory =
  | "NO_RECENT_ACCESS"
  | "NO_RECENT_WORKOUT_LOG"
  | "LOW_WEEKLY_FREQUENCY"
  | "PLAN_EXPIRING"
  | "PLAN_EXPIRED"
  | "ASSESSMENT_OVERDUE"
  | "REASSESSMENT_UPCOMING"
  | "CONSULTATION_NO_RETURN";

export interface RetentionConfigDTO {
  daysWithoutAccessAlert: number;
  daysWithoutWorkoutAlert: number;
  lowFrequencyMinPerWeek: number;
  planExpiringDaysAhead: number;
}

export interface RetentionAlertDTO {
  category: RetentionAlertCategory;
  severity: "warning" | "attention" | "info";
  label: string;
  detail: string;
}

export interface RetentionFollowUpDTO {
  id: string;
  studentId: string;
  studentName: string;
  category: string;
  channel: string;
  summary: string;
  outcome: string | null;
  nextActionDate: string | null;
  createdAt: string;
}

export interface RetentionStudentRowDTO {
  studentId: string;
  name: string;
  email: string;
  goal: string | null;
  lastAccessAt: string | null;
  daysSinceAccess: number | null;
  lastLogAt: string | null;
  daysSinceLog: number | null;
  sessionsLast7Days: number;
  activePlan: {
    id: string;
    name: string;
    version: number;
    endsAt: string | null;
  } | null;
  alerts: RetentionAlertDTO[];
  lastFollowUp: RetentionFollowUpDTO | null;
}

export interface TrainerRetentionDashboardData {
  config: RetentionConfigDTO;
  summary: {
    totalActiveStudents: number;
    studentsNeedingAttention: number;
    countsByCategory: Record<RetentionAlertCategory, number>;
  };
  students: RetentionStudentRowDTO[];
  recentFollowUps: RetentionFollowUpDTO[];
  methodologyNote: string;
}

function diffDaysFloor(from: Date, to: Date): number {
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000)));
}

export async function ensureRetentionConfig(
  trainerId: string,
): Promise<RetentionConfigDTO> {
  const existing = await db.trainerRetentionConfig.findUnique({
    where: { trainerId },
  });
  if (existing) {
    return {
      daysWithoutAccessAlert: existing.daysWithoutAccessAlert,
      daysWithoutWorkoutAlert: existing.daysWithoutWorkoutAlert,
      lowFrequencyMinPerWeek: existing.lowFrequencyMinPerWeek,
      planExpiringDaysAhead: existing.planExpiringDaysAhead,
    };
  }
  const created = await db.trainerRetentionConfig.create({
    data: {
      trainerId,
      daysWithoutAccessAlert: 5,
      daysWithoutWorkoutAlert: 4,
      lowFrequencyMinPerWeek: 2,
      planExpiringDaysAhead: 7,
    },
  });
  return {
    daysWithoutAccessAlert: created.daysWithoutAccessAlert,
    daysWithoutWorkoutAlert: created.daysWithoutWorkoutAlert,
    lowFrequencyMinPerWeek: created.lowFrequencyMinPerWeek,
    planExpiringDaysAhead: created.planExpiringDaysAhead,
  };
}

export async function updateRetentionConfig(
  trainerId: string,
  actorUserId: string,
  input: Partial<RetentionConfigDTO>,
): Promise<RetentionConfigDTO> {
  const current = await ensureRetentionConfig(trainerId);
  const updated = await db.trainerRetentionConfig.update({
    where: { trainerId },
    data: {
      daysWithoutAccessAlert:
        input.daysWithoutAccessAlert !== undefined
          ? Math.max(1, Math.min(90, Math.round(input.daysWithoutAccessAlert)))
          : current.daysWithoutAccessAlert,
      daysWithoutWorkoutAlert:
        input.daysWithoutWorkoutAlert !== undefined
          ? Math.max(1, Math.min(90, Math.round(input.daysWithoutWorkoutAlert)))
          : current.daysWithoutWorkoutAlert,
      lowFrequencyMinPerWeek:
        input.lowFrequencyMinPerWeek !== undefined
          ? Math.max(1, Math.min(14, Math.round(input.lowFrequencyMinPerWeek)))
          : current.lowFrequencyMinPerWeek,
      planExpiringDaysAhead:
        input.planExpiringDaysAhead !== undefined
          ? Math.max(1, Math.min(60, Math.round(input.planExpiringDaysAhead)))
          : current.planExpiringDaysAhead,
    },
  });

  await recordAuditLog({
    actorUserId,
    trainerId,
    action: "RETENTION_CONFIG_UPDATED",
    entityType: "TrainerRetentionConfig",
    entityId: updated.id,
    metadata: {
      daysWithoutAccessAlert: updated.daysWithoutAccessAlert,
      daysWithoutWorkoutAlert: updated.daysWithoutWorkoutAlert,
      lowFrequencyMinPerWeek: updated.lowFrequencyMinPerWeek,
      planExpiringDaysAhead: updated.planExpiringDaysAhead,
    },
  });

  return {
    daysWithoutAccessAlert: updated.daysWithoutAccessAlert,
    daysWithoutWorkoutAlert: updated.daysWithoutWorkoutAlert,
    lowFrequencyMinPerWeek: updated.lowFrequencyMinPerWeek,
    planExpiringDaysAhead: updated.planExpiringDaysAhead,
  };
}

export async function getTrainerRetentionDashboard(
  trainerId: string,
): Promise<TrainerRetentionDashboardData> {
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [config, links, recentFollowUpRows] = await Promise.all([
    ensureRetentionConfig(trainerId),
    db.trainerStudent.findMany({
      where: { trainerId, status: "ACTIVE" },
      include: {
        student: {
          include: {
            user: {
              select: { id: true, name: true, email: true, lastAccessAt: true },
            },
            workoutPlans: {
              where: { trainerId, isActive: true, status: "PUBLISHED" },
              orderBy: { publishedAt: "desc" },
              take: 1,
              select: { id: true, name: true, version: true, endsAt: true },
            },
            workoutSessions: {
              where: {
                trainerId,
                status: { in: ["COMPLETED", "PARTIALLY_COMPLETED"] },
              },
              orderBy: { startedAt: "desc" },
              take: 25,
              select: { id: true, startedAt: true },
            },
            runningSessions: {
              where: { trainerId, status: "COMPLETED" },
              orderBy: { startedAt: "desc" },
              take: 25,
              select: { id: true, startedAt: true },
            },
            routineItems: {
              where: { trainerId, status: "PENDING" },
              orderBy: { scheduledDate: "asc" },
            },
            retentionFollowUps: {
              where: { trainerId },
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.retentionFollowUp.findMany({
      where: { trainerId },
      orderBy: { createdAt: "desc" },
      take: 20,
      include: {
        student: {
          select: { user: { select: { name: true } } },
        },
      },
    }),
  ]);

  const countsByCategory: Record<RetentionAlertCategory, number> = {
    NO_RECENT_ACCESS: 0,
    NO_RECENT_WORKOUT_LOG: 0,
    LOW_WEEKLY_FREQUENCY: 0,
    PLAN_EXPIRING: 0,
    PLAN_EXPIRED: 0,
    ASSESSMENT_OVERDUE: 0,
    REASSESSMENT_UPCOMING: 0,
    CONSULTATION_NO_RETURN: 0,
  };

  const students: RetentionStudentRowDTO[] = links.map((link) => {
    const st = link.student;
    const tz = normalizeTimezone(st.timezone);
    const todayDate = formatLocalDate(now, tz);
    const sevenDaysAheadDate = addDaysToLocalDate(todayDate, 7);

    const lastAccess = st.user.lastAccessAt;
    const daysSinceAccess = lastAccess ? diffDaysFloor(lastAccess, now) : null;

    const activityDates = [
      ...st.workoutSessions.map((s) => s.startedAt),
      ...st.runningSessions.map((r) => r.startedAt),
    ].sort((a, b) => b.getTime() - a.getTime());

    const lastLogAt = activityDates[0] ?? null;
    const daysSinceLog = lastLogAt ? diffDaysFloor(lastLogAt, now) : null;
    const sessionsLast7Days = activityDates.filter(
      (dt) => dt.getTime() >= sevenDaysAgo.getTime(),
    ).length;

    const activePlan = st.workoutPlans[0] ?? null;
    const alerts: RetentionAlertDTO[] = [];

    if (lastAccess === null || (daysSinceAccess !== null && daysSinceAccess >= config.daysWithoutAccessAlert)) {
      alerts.push({
        category: "NO_RECENT_ACCESS",
        severity: "warning",
        label: "Sem acesso recente no app",
        detail:
          lastAccess === null
            ? "Nenhum acesso registrado no aplicativo até o momento."
            : `Último acesso no aplicativo há ${daysSinceAccess} dia(s) (limite: ${config.daysWithoutAccessAlert}d).`,
      });
    }

    if (lastLogAt === null || (daysSinceLog !== null && daysSinceLog >= config.daysWithoutWorkoutAlert)) {
      alerts.push({
        category: "NO_RECENT_WORKOUT_LOG",
        severity: "warning",
        label: "Sem registro de treino no app",
        detail:
          lastLogAt === null
            ? "Nenhum registro de treino ou corrida enviado pelo app (ausência de registro no app não comprova ausência presencial de treino)."
            : `Sem registros de treino ou corrida no app há ${daysSinceLog} dia(s) (ausência de registro não comprova ausência presencial de treino).`,
      });
    }

    if (sessionsLast7Days < config.lowFrequencyMinPerWeek) {
      alerts.push({
        category: "LOW_WEEKLY_FREQUENCY",
        severity: "attention",
        label: "Baixa frequência registrada",
        detail: `${sessionsLast7Days} registro(s) nos últimos 7 dias (referência: ${config.lowFrequencyMinPerWeek}/semana).`,
      });
    }

    if (activePlan?.endsAt) {
      const msLeft = activePlan.endsAt.getTime() - now.getTime();
      if (msLeft < 0) {
        alerts.push({
          category: "PLAN_EXPIRED",
          severity: "warning",
          label: "Ficha vencida",
          detail: `A ficha "${activePlan.name}" venceu em ${formatLocalDate(activePlan.endsAt, tz)}.`,
        });
      } else {
        const daysLeft = Math.ceil(msLeft / (24 * 60 * 60 * 1000));
        if (daysLeft <= config.planExpiringDaysAhead) {
          alerts.push({
            category: "PLAN_EXPIRING",
            severity: "attention",
            label: "Ficha próxima do vencimento",
            detail: `A ficha "${activePlan.name}" vence em ${daysLeft} dia(s) (${formatLocalDate(activePlan.endsAt, tz)}).`,
          });
        }
      }
    }

    const overdueAssessments = st.routineItems.filter(
      (item) =>
        (item.type === "PHYSICAL_ASSESSMENT" || item.type === "REASSESSMENT") &&
        item.scheduledDate < todayDate,
    );
    if (overdueAssessments.length > 0) {
      alerts.push({
        category: "ASSESSMENT_OVERDUE",
        severity: "warning",
        label: "Avaliação física atrasada",
        detail: `${overdueAssessments[0].title} pendente desde ${overdueAssessments[0].scheduledDate}.`,
      });
    }

    const upcomingReassessments = st.routineItems.filter(
      (item) =>
        item.type === "REASSESSMENT" &&
        item.scheduledDate >= todayDate &&
        item.scheduledDate <= sevenDaysAheadDate,
    );
    if (upcomingReassessments.length > 0) {
      alerts.push({
        category: "REASSESSMENT_UPCOMING",
        severity: "info",
        label: "Reavaliação programada",
        detail: `${upcomingReassessments[0].title} em ${upcomingReassessments[0].scheduledDate}.`,
      });
    }

    const overdueConsultations = st.routineItems.filter(
      (item) => item.type === "CONSULTATION" && item.scheduledDate < todayDate,
    );
    if (overdueConsultations.length > 0) {
      alerts.push({
        category: "CONSULTATION_NO_RETURN",
        severity: "attention",
        label: "Consulta sem retorno registrado",
        detail: `${overdueConsultations[0].title} prevista em ${overdueConsultations[0].scheduledDate}.`,
      });
    }

    for (const alert of alerts) {
      countsByCategory[alert.category] += 1;
    }

    const lastFollow = st.retentionFollowUps[0] ?? null;

    return {
      studentId: st.id,
      name: st.user.name,
      email: st.user.email,
      goal: st.goal,
      lastAccessAt: lastAccess ? lastAccess.toISOString() : null,
      daysSinceAccess,
      lastLogAt: lastLogAt ? lastLogAt.toISOString() : null,
      daysSinceLog,
      sessionsLast7Days,
      activePlan: activePlan
        ? {
            id: activePlan.id,
            name: activePlan.name,
            version: activePlan.version,
            endsAt: activePlan.endsAt ? activePlan.endsAt.toISOString() : null,
          }
        : null,
      alerts,
      lastFollowUp: lastFollow
        ? {
            id: lastFollow.id,
            studentId: st.id,
            studentName: st.user.name,
            category: lastFollow.category,
            channel: lastFollow.channel,
            summary: lastFollow.summary,
            outcome: lastFollow.outcome,
            nextActionDate: lastFollow.nextActionDate
              ? lastFollow.nextActionDate.toISOString()
              : null,
            createdAt: lastFollow.createdAt.toISOString(),
          }
        : null,
    };
  });

  // Ordenar por maior quantidade de alertas
  students.sort((a, b) => b.alerts.length - a.alerts.length);

  const recentFollowUps: RetentionFollowUpDTO[] = recentFollowUpRows.map((row) => ({
    id: row.id,
    studentId: row.studentId,
    studentName: row.student.user.name,
    category: row.category,
    channel: row.channel,
    summary: row.summary,
    outcome: row.outcome,
    nextActionDate: row.nextActionDate ? row.nextActionDate.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }));

  return {
    config,
    summary: {
      totalActiveStudents: students.length,
      studentsNeedingAttention: students.filter((s) => s.alerts.length > 0).length,
      countsByCategory,
    },
    students,
    recentFollowUps,
    methodologyNote:
      "Indicadores calculados exclusivamente por regras objetivas e intervalos configurados pelo personal com base nos registros do aplicativo. A ausência de registros no app não comprova ausência presencial de treinamento e não há classificação automática por inteligência artificial.",
  };
}

export async function recordRetentionFollowUp(
  trainerId: string,
  studentId: string,
  actorUserId: string,
  input: {
    category: string;
    channel: string;
    summary: string;
    outcome?: string | null;
    nextActionDate?: string | null;
  },
): Promise<RetentionFollowUpDTO> {
  await assertTrainerOwnsStudent(trainerId, studentId, actorUserId);

  const created = await db.retentionFollowUp.create({
    data: {
      trainerId,
      studentId,
      category: input.category.trim().slice(0, 60),
      channel: input.channel.trim().slice(0, 40),
      summary: input.summary.trim().slice(0, 500),
      outcome: input.outcome?.trim().slice(0, 300) || null,
      nextActionDate: input.nextActionDate ? new Date(input.nextActionDate) : null,
    },
    include: {
      student: { select: { user: { select: { name: true } } } },
    },
  });

  await recordAuditLog({
    actorUserId,
    trainerId,
    action: "RETENTION_FOLLOWUP_RECORDED",
    entityType: "RetentionFollowUp",
    entityId: created.id,
    metadata: {
      studentId,
      category: created.category,
      channel: created.channel,
    },
  });

  return {
    id: created.id,
    studentId: created.studentId,
    studentName: created.student.user.name,
    category: created.category,
    channel: created.channel,
    summary: created.summary,
    outcome: created.outcome,
    nextActionDate: created.nextActionDate
      ? created.nextActionDate.toISOString()
      : null,
    createdAt: created.createdAt.toISOString(),
  };
}
