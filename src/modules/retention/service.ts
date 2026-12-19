import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import {
  addDaysToLocalDate,
  formatLocalDate,
  normalizeTimezone,
} from "@/lib/timezone";
import { signPhotoAccessToken } from "@/modules/assessments/photo-storage";
import { assertTrainerOwnsStudent } from "@/modules/tenant/guard";

export type RetentionAlertCategory =
  | "NO_RECENT_ACCESS"
  | "NO_RECENT_WORKOUT_LOG"
  | "LOW_WEEKLY_FREQUENCY"
  | "PLAN_EXPIRING"
  | "PLAN_EXPIRED"
  | "ASSESSMENT_OVERDUE"
  | "REASSESSMENT_UPCOMING"
  | "CONSULTATION_NO_RETURN"
  | "GOAL_NOT_MET"
  | "STUDENT_RETURNED";

export type RetentionClassification = "GREEN" | "YELLOW" | "RED";

export interface RetentionConfigDTO {
  daysWithoutAccessAlert: number;
  daysWithoutWorkoutAlert: number;
  lowFrequencyMinPerWeek: number;
  planExpiringDaysAhead: number;
  assessmentOverdueDays: number;
  inactivityReturnDays: number;
  ruleNoAccessEnabled: boolean;
  ruleNoWorkoutEnabled: boolean;
  ruleLowFrequencyEnabled: boolean;
  rulePlanExpiringEnabled: boolean;
  ruleAssessmentOverdueEnabled: boolean;
  ruleConsultationMissedEnabled: boolean;
  ruleGoalMissedEnabled: boolean;
  ruleReturnedEnabled: boolean;
}

export interface RetentionAlertDTO {
  category: RetentionAlertCategory;
  eventKey: string;
  severity: "warning" | "attention" | "info" | "positive";
  label: string;
  detail: string;
}

export interface RetentionFollowUpDTO {
  id: string;
  studentId: string;
  studentName: string;
  category: string;
  alertCategory: string | null;
  channel: string;
  summary: string;
  outcome: string | null;
  internalNotes: string | null;
  status: string;
  nextActionDate: string | null;
  createdAt: string;
}

export interface RetentionStudentRowDTO {
  studentId: string;
  name: string;
  email: string;
  goal: string | null;
  classification: RetentionClassification;
  classificationReason: string;
  adherencePercent: number;
  lastAccessAt: string | null;
  daysSinceAccess: number | null;
  lastLogAt: string | null;
  daysSinceLog: number | null;
  sessionsLast7Days: number;
  returnedRecently: boolean;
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
    inactiveStudents: number;
    lowFrequencyStudents: number;
    pendingAssessmentsStudents: number;
    expiringPlansStudents: number;
    returnedStudents: number;
    averageAdherencePercent: number;
    countsByClassification: Record<RetentionClassification, number>;
    countsByCategory: Record<RetentionAlertCategory, number>;
  };
  activityTrend: Array<{
    date: string;
    workouts: number;
    runs: number;
    total: number;
  }>;
  recentSharedPhotos: Array<{
    id: string;
    studentId: string;
    studentName: string;
    pose: string;
    takenDate: string;
    url: string;
  }>;
  students: RetentionStudentRowDTO[];
  recentFollowUps: RetentionFollowUpDTO[];
  methodologyNote: string;
}

function diffDaysFloor(from: Date, to: Date): number {
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000)));
}

function mapConfig(row: {
  daysWithoutAccessAlert: number;
  daysWithoutWorkoutAlert: number;
  lowFrequencyMinPerWeek: number;
  planExpiringDaysAhead: number;
  assessmentOverdueDays: number;
  inactivityReturnDays: number;
  ruleNoAccessEnabled: boolean;
  ruleNoWorkoutEnabled: boolean;
  ruleLowFrequencyEnabled: boolean;
  rulePlanExpiringEnabled: boolean;
  ruleAssessmentOverdueEnabled: boolean;
  ruleConsultationMissedEnabled: boolean;
  ruleGoalMissedEnabled: boolean;
  ruleReturnedEnabled: boolean;
}): RetentionConfigDTO {
  return {
    daysWithoutAccessAlert: row.daysWithoutAccessAlert,
    daysWithoutWorkoutAlert: row.daysWithoutWorkoutAlert,
    lowFrequencyMinPerWeek: row.lowFrequencyMinPerWeek,
    planExpiringDaysAhead: row.planExpiringDaysAhead,
    assessmentOverdueDays: row.assessmentOverdueDays,
    inactivityReturnDays: row.inactivityReturnDays,
    ruleNoAccessEnabled: row.ruleNoAccessEnabled,
    ruleNoWorkoutEnabled: row.ruleNoWorkoutEnabled,
    ruleLowFrequencyEnabled: row.ruleLowFrequencyEnabled,
    rulePlanExpiringEnabled: row.rulePlanExpiringEnabled,
    ruleAssessmentOverdueEnabled: row.ruleAssessmentOverdueEnabled,
    ruleConsultationMissedEnabled: row.ruleConsultationMissedEnabled,
    ruleGoalMissedEnabled: row.ruleGoalMissedEnabled,
    ruleReturnedEnabled: row.ruleReturnedEnabled,
  };
}

export async function ensureRetentionConfig(
  trainerId: string,
): Promise<RetentionConfigDTO> {
  const row = await db.trainerRetentionConfig.upsert({
    where: { trainerId },
    update: {},
    create: {
      trainerId,
      daysWithoutAccessAlert: 5,
      daysWithoutWorkoutAlert: 4,
      lowFrequencyMinPerWeek: 2,
      planExpiringDaysAhead: 7,
      assessmentOverdueDays: 30,
      inactivityReturnDays: 7,
    },
  });
  return mapConfig(row);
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
      assessmentOverdueDays:
        input.assessmentOverdueDays !== undefined
          ? Math.max(7, Math.min(180, Math.round(input.assessmentOverdueDays)))
          : current.assessmentOverdueDays,
      inactivityReturnDays:
        input.inactivityReturnDays !== undefined
          ? Math.max(3, Math.min(90, Math.round(input.inactivityReturnDays)))
          : current.inactivityReturnDays,
      ruleNoAccessEnabled: input.ruleNoAccessEnabled ?? current.ruleNoAccessEnabled,
      ruleNoWorkoutEnabled: input.ruleNoWorkoutEnabled ?? current.ruleNoWorkoutEnabled,
      ruleLowFrequencyEnabled:
        input.ruleLowFrequencyEnabled ?? current.ruleLowFrequencyEnabled,
      rulePlanExpiringEnabled:
        input.rulePlanExpiringEnabled ?? current.rulePlanExpiringEnabled,
      ruleAssessmentOverdueEnabled:
        input.ruleAssessmentOverdueEnabled ?? current.ruleAssessmentOverdueEnabled,
      ruleConsultationMissedEnabled:
        input.ruleConsultationMissedEnabled ?? current.ruleConsultationMissedEnabled,
      ruleGoalMissedEnabled:
        input.ruleGoalMissedEnabled ?? current.ruleGoalMissedEnabled,
      ruleReturnedEnabled: input.ruleReturnedEnabled ?? current.ruleReturnedEnabled,
    },
  });

  await recordAuditLog({
    actorUserId,
    trainerId,
    action: "RETENTION_CONFIG_UPDATED",
    entityType: "TrainerRetentionConfig",
    entityId: updated.id,
    metadata: { ...mapConfig(updated) },
  });

  return mapConfig(updated);
}

export async function getTrainerRetentionDashboard(
  trainerId: string,
  viewerUserId?: string,
): Promise<TrainerRetentionDashboardData> {
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [config, links, recentFollowUpRows, resolutions, sharedPhotos] = await Promise.all([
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
              take: 40,
              select: { id: true, startedAt: true },
            },
            runningSessions: {
              where: { trainerId, status: "COMPLETED" },
              orderBy: { startedAt: "desc" },
              take: 40,
              select: { id: true, startedAt: true, localDate: true, distanceKm: true },
            },
            runningPrescriptions: {
              where: { trainerId, isActive: true },
              orderBy: { updatedAt: "desc" },
              take: 1,
              select: { weeklyGoalKm: true },
            },
            physicalAssessments: {
              where: { trainerId, status: { in: ["PUBLISHED", "SUPERSEDED"] } },
              orderBy: { assessmentDate: "desc" },
              take: 1,
              select: { assessmentDate: true },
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
      take: 25,
      include: {
        student: {
          select: { user: { select: { name: true } } },
        },
      },
    }),
    db.retentionAlertResolution.findMany({
      where: { trainerId },
      select: { studentId: true, eventKey: true },
    }),
    viewerUserId
      ? db.progressPhoto.findMany({
          where: {
            trainerId,
            shareWithTrainer: true,
            deletedAt: null,
            student: {
              trainerLinks: {
                some: { trainerId, status: "ACTIVE" },
              },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 6,
          include: {
            student: { select: { user: { select: { name: true } } } },
          },
        })
      : Promise.resolve([]),
  ]);

  const resolvedSet = new Set(resolutions.map((r) => `${r.studentId}:${r.eventKey}`));

  const countsByCategory: Record<RetentionAlertCategory, number> = {
    NO_RECENT_ACCESS: 0,
    NO_RECENT_WORKOUT_LOG: 0,
    LOW_WEEKLY_FREQUENCY: 0,
    PLAN_EXPIRING: 0,
    PLAN_EXPIRED: 0,
    ASSESSMENT_OVERDUE: 0,
    REASSESSMENT_UPCOMING: 0,
    CONSULTATION_NO_RETURN: 0,
    GOAL_NOT_MET: 0,
    STUDENT_RETURNED: 0,
  };

  const countsByClassification: Record<RetentionClassification, number> = {
    GREEN: 0,
    YELLOW: 0,
    RED: 0,
  };

  // Tendência diária dos últimos 30 dias para gráfico no painel do personal
  const trendMap = new Map<string, { workouts: number; runs: number }>();
  const todaySp = formatLocalDate(now, "America/Sao_Paulo");
  for (let i = 29; i >= 0; i--) {
    trendMap.set(addDaysToLocalDate(todaySp, -i), { workouts: 0, runs: 0 });
  }

  const pushAlert = (
    studentId: string,
    target: RetentionAlertDTO[],
    alert: RetentionAlertDTO,
  ) => {
    if (resolvedSet.has(`${studentId}:${alert.eventKey}`)) {
      return;
    }
    target.push(alert);
  };

  const students: RetentionStudentRowDTO[] = links.map((link) => {
    const st = link.student;
    const tz = normalizeTimezone(st.timezone);
    const todayDate = formatLocalDate(now, tz);
    const sevenDaysAheadDate = addDaysToLocalDate(todayDate, 7);

    // Popula tendência de 30 dias
    for (const w of st.workoutSessions) {
      if (w.startedAt >= thirtyDaysAgo) {
        const d = formatLocalDate(w.startedAt, "America/Sao_Paulo");
        const bucket = trendMap.get(d);
        if (bucket) bucket.workouts += 1;
      }
    }
    for (const r of st.runningSessions) {
      if (r.startedAt >= thirtyDaysAgo) {
        const d = formatLocalDate(r.startedAt, "America/Sao_Paulo");
        const bucket = trendMap.get(d);
        if (bucket) bucket.runs += 1;
      }
    }

    const lastAccess = st.user.lastAccessAt;
    const daysSinceAccess = lastAccess ? diffDaysFloor(lastAccess, now) : null;

    const activityDates = [
      ...st.workoutSessions.map((s) => s.startedAt),
      ...st.runningSessions.map((r) => r.startedAt),
    ].sort((a, b) => b.getTime() - a.getTime());

    const lastLogAt = activityDates[0] ?? null;
    const prevLogAt = activityDates[1] ?? null;
    const daysSinceLog = lastLogAt ? diffDaysFloor(lastLogAt, now) : null;
    const sessionsLast7Days = activityDates.filter(
      (dt) => dt.getTime() >= sevenDaysAgo.getTime(),
    ).length;

    const weeklyExpected = Math.max(1, config.lowFrequencyMinPerWeek);
    const adherencePercent = Math.min(
      100,
      Math.round((sessionsLast7Days / weeklyExpected) * 100),
    );

    const activePlan = st.workoutPlans[0] ?? null;
    const alerts: RetentionAlertDTO[] = [];

    if (
      config.ruleNoAccessEnabled &&
      (lastAccess === null ||
        (daysSinceAccess !== null && daysSinceAccess >= config.daysWithoutAccessAlert))
    ) {
      const bucketDate = todayDate.slice(0, 10);
      pushAlert(st.id, alerts, {
        category: "NO_RECENT_ACCESS",
        eventKey: `NO_ACCESS:${lastAccess ? formatLocalDate(lastAccess, tz) : "NEVER"}:${bucketDate.slice(0, 7)}`,
        severity: "warning",
        label: "Sem acesso recente no app",
        detail:
          lastAccess === null
            ? "Nenhum acesso registrado no aplicativo até o momento."
            : `Último acesso no aplicativo há ${daysSinceAccess} dia(s) (regra: ${config.daysWithoutAccessAlert}d).`,
      });
    }

    if (
      config.ruleNoWorkoutEnabled &&
      (lastLogAt === null ||
        (daysSinceLog !== null && daysSinceLog >= config.daysWithoutWorkoutAlert))
    ) {
      pushAlert(st.id, alerts, {
        category: "NO_RECENT_WORKOUT_LOG",
        eventKey: `NO_WORKOUT:${lastLogAt ? formatLocalDate(lastLogAt, tz) : "NEVER"}`,
        severity: "warning",
        label: "Sem registro de treino no app",
        detail:
          lastLogAt === null
            ? "Nenhum treino registrado no app (ausência de registro não comprova ausência presencial)."
            : `Sem registros no app há ${daysSinceLog} dia(s) (ausência de registro não comprova ausência presencial).`,
      });
    }

    if (config.ruleLowFrequencyEnabled && sessionsLast7Days < config.lowFrequencyMinPerWeek) {
      pushAlert(st.id, alerts, {
        category: "LOW_WEEKLY_FREQUENCY",
        eventKey: `LOW_FREQ:${todayDate.slice(0, 7)}:${Math.floor(Number(todayDate.slice(8, 10)) / 7)}`,
        severity: "attention",
        label: "Baixa frequência registrada",
        detail: `${sessionsLast7Days} registro(s) nos últimos 7 dias (referência: ${config.lowFrequencyMinPerWeek}/semana).`,
      });
    }

    if (config.rulePlanExpiringEnabled && activePlan?.endsAt) {
      const msLeft = activePlan.endsAt.getTime() - now.getTime();
      const endDateStr = formatLocalDate(activePlan.endsAt, tz);
      if (msLeft < 0) {
        pushAlert(st.id, alerts, {
          category: "PLAN_EXPIRED",
          eventKey: `PLAN_EXPIRED:${activePlan.id}:${endDateStr}`,
          severity: "warning",
          label: "Ficha vencida",
          detail: `A ficha "${activePlan.name}" venceu em ${endDateStr}.`,
        });
      } else {
        const daysLeft = Math.ceil(msLeft / (24 * 60 * 60 * 1000));
        if (daysLeft <= config.planExpiringDaysAhead) {
          pushAlert(st.id, alerts, {
            category: "PLAN_EXPIRING",
            eventKey: `PLAN_EXPIRING:${activePlan.id}:${endDateStr}`,
            severity: "attention",
            label: "Ficha próxima do vencimento",
            detail: `A ficha "${activePlan.name}" vence em ${daysLeft} dia(s) (${endDateStr}).`,
          });
        }
      }
    }

    if (config.ruleAssessmentOverdueEnabled) {
      const overdueAssessments = st.routineItems.filter(
        (item) =>
          (item.type === "PHYSICAL_ASSESSMENT" || item.type === "REASSESSMENT") &&
          item.scheduledDate < todayDate,
      );
      if (overdueAssessments.length > 0) {
        pushAlert(st.id, alerts, {
          category: "ASSESSMENT_OVERDUE",
          eventKey: `ASSESS_OVERDUE:${overdueAssessments[0].id}`,
          severity: "warning",
          label: "Avaliação física atrasada",
          detail: `${overdueAssessments[0].title} pendente desde ${overdueAssessments[0].scheduledDate}.`,
        });
      } else if (st.physicalAssessments[0]) {
        const lastAssessDate = new Date(`${st.physicalAssessments[0].assessmentDate}T12:00:00.000Z`);
        const daysSinceAssess = diffDaysFloor(lastAssessDate, now);
        if (daysSinceAssess >= config.assessmentOverdueDays) {
          pushAlert(st.id, alerts, {
            category: "ASSESSMENT_OVERDUE",
            eventKey: `ASSESS_AGE:${st.physicalAssessments[0].assessmentDate}`,
            severity: "attention",
            label: "Avaliação física pendente",
            detail: `Última avaliação publicada há ${daysSinceAssess} dia(s) (regra: ${config.assessmentOverdueDays}d).`,
          });
        }
      }
    }

    const upcomingReassessments = st.routineItems.filter(
      (item) =>
        item.type === "REASSESSMENT" &&
        item.scheduledDate >= todayDate &&
        item.scheduledDate <= sevenDaysAheadDate,
    );
    if (upcomingReassessments.length > 0) {
      pushAlert(st.id, alerts, {
        category: "REASSESSMENT_UPCOMING",
        eventKey: `REASSESS_UP:${upcomingReassessments[0].id}`,
        severity: "info",
        label: "Reavaliação programada",
        detail: `${upcomingReassessments[0].title} em ${upcomingReassessments[0].scheduledDate}.`,
      });
    }

    // Não presume falta em consulta apenas por ausência de acesso no app!
    if (config.ruleConsultationMissedEnabled) {
      const overdueConsultations = st.routineItems.filter(
        (item) => item.type === "CONSULTATION" && item.scheduledDate < todayDate,
      );
      if (overdueConsultations.length > 0) {
        pushAlert(st.id, alerts, {
          category: "CONSULTATION_NO_RETURN",
          eventKey: `CONSULT:${overdueConsultations[0].id}`,
          severity: "attention",
          label: "Consulta sem retorno registrado",
          detail: `${overdueConsultations[0].title} prevista em ${overdueConsultations[0].scheduledDate} — confirme presencialmente antes de marcar falta.`,
        });
      }
    }

    // Meta semanal de corrida não cumprida
    if (config.ruleGoalMissedEnabled && st.runningPrescriptions[0]?.weeklyGoalKm) {
      const targetKm = st.runningPrescriptions[0].weeklyGoalKm;
      const runKmLast7 = st.runningSessions
        .filter((r) => r.startedAt >= sevenDaysAgo)
        .reduce((acc, r) => acc + r.distanceKm, 0);
      if (runKmLast7 < targetKm * 0.5) {
        pushAlert(st.id, alerts, {
          category: "GOAL_NOT_MET",
          eventKey: `RUN_GOAL_LOW:${todayDate.slice(0, 7)}:${Math.floor(Number(todayDate.slice(8, 10)) / 7)}`,
          severity: "attention",
          label: "Objetivo de corrida abaixo do previsto",
          detail: `${runKmLast7.toFixed(1)} km de ${targetKm.toFixed(1)} km nos últimos 7 dias.`,
        });
      }
    }

    // Aluno retornou após período de inatividade
    let returnedRecently = false;
    if (
      config.ruleReturnedEnabled &&
      lastLogAt &&
      prevLogAt &&
      diffDaysFloor(lastLogAt, now) <= 3 &&
      diffDaysFloor(prevLogAt, lastLogAt) >= config.inactivityReturnDays
    ) {
      returnedRecently = true;
      pushAlert(st.id, alerts, {
        category: "STUDENT_RETURNED",
        eventKey: `RETURNED:${formatLocalDate(lastLogAt, tz)}`,
        severity: "positive",
        label: "Retornou aos treinos",
        detail: `Voltou a registrar atividade em ${formatLocalDate(lastLogAt, tz)} após ${diffDaysFloor(prevLogAt, lastLogAt)} dias sem registro.`,
      });
    }

    for (const alert of alerts) {
      countsByCategory[alert.category] += 1;
    }

    // Classificação transparente por regras objetivas (Verde / Amarelo / Vermelho)
    const warningAlerts = alerts.filter((a) => a.severity === "warning");
    const attentionAlerts = alerts.filter((a) => a.severity === "attention");
    let classification: RetentionClassification = "GREEN";
    let classificationReason = "Acompanhamento regular dentro das regras configuradas.";
    if (warningAlerts.length > 0) {
      classification = "RED";
      classificationReason = warningAlerts[0].label;
    } else if (attentionAlerts.length > 0) {
      classification = "YELLOW";
      classificationReason = attentionAlerts[0].label;
    }
    countsByClassification[classification] += 1;

    const lastFollow = st.retentionFollowUps[0] ?? null;

    return {
      studentId: st.id,
      name: st.user.name,
      email: st.user.email,
      goal: st.goal,
      classification,
      classificationReason,
      adherencePercent,
      lastAccessAt: lastAccess ? lastAccess.toISOString() : null,
      daysSinceAccess,
      lastLogAt: lastLogAt ? lastLogAt.toISOString() : null,
      daysSinceLog,
      sessionsLast7Days,
      returnedRecently,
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
            alertCategory: lastFollow.alertCategory,
            channel: lastFollow.channel,
            summary: lastFollow.summary,
            outcome: lastFollow.outcome,
            internalNotes: lastFollow.internalNotes,
            status: lastFollow.status,
            nextActionDate: lastFollow.nextActionDate
              ? lastFollow.nextActionDate.toISOString()
              : null,
            createdAt: lastFollow.createdAt.toISOString(),
          }
        : null,
    };
  });

  const severityOrder: Record<RetentionClassification, number> = {
    RED: 0,
    YELLOW: 1,
    GREEN: 2,
  };
  students.sort(
    (a, b) =>
      severityOrder[a.classification] - severityOrder[b.classification] ||
      b.alerts.length - a.alerts.length,
  );

  const recentFollowUps: RetentionFollowUpDTO[] = recentFollowUpRows.map((row) => ({
    id: row.id,
    studentId: row.studentId,
    studentName: row.student.user.name,
    category: row.category,
    alertCategory: row.alertCategory,
    channel: row.channel,
    summary: row.summary,
    outcome: row.outcome,
    internalNotes: row.internalNotes,
    status: row.status,
    nextActionDate: row.nextActionDate ? row.nextActionDate.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }));

  const activityTrend = Array.from(trendMap.entries()).map(([date, vals]) => ({
    date,
    workouts: vals.workouts,
    runs: vals.runs,
    total: vals.workouts + vals.runs,
  }));

  const averageAdherencePercent =
    students.length > 0
      ? Math.round(
          students.reduce((acc, s) => acc + s.adherencePercent, 0) / students.length,
        )
      : 0;

  return {
    config,
    summary: {
      totalActiveStudents: students.length,
      studentsNeedingAttention: students.filter((s) => s.classification !== "GREEN").length,
      inactiveStudents: students.filter((s) =>
        s.alerts.some(
          (a) =>
            a.category === "NO_RECENT_ACCESS" ||
            a.category === "NO_RECENT_WORKOUT_LOG",
        ),
      ).length,
      lowFrequencyStudents: students.filter((s) =>
        s.alerts.some((a) => a.category === "LOW_WEEKLY_FREQUENCY"),
      ).length,
      pendingAssessmentsStudents: students.filter((s) =>
        s.alerts.some((a) => a.category === "ASSESSMENT_OVERDUE"),
      ).length,
      expiringPlansStudents: students.filter((s) =>
        s.alerts.some(
          (a) => a.category === "PLAN_EXPIRING" || a.category === "PLAN_EXPIRED",
        ),
      ).length,
      returnedStudents: students.filter((s) => s.returnedRecently).length,
      averageAdherencePercent,
      countsByClassification,
      countsByCategory,
    },
    activityTrend,
    recentSharedPhotos: sharedPhotos.map((p) => {
      const token = viewerUserId ? signPhotoAccessToken(p.id, viewerUserId) : "";
      return {
        id: p.id,
        studentId: p.studentId,
        studentName: p.student.user.name,
        pose: p.pose,
        takenDate: p.takenDate,
        url: token
          ? `/api/assessments/photos/${p.id}?token=${encodeURIComponent(token)}`
          : `/api/assessments/photos/${p.id}`,
      };
    }),
    students,
    recentFollowUps,
    methodologyNote:
      "Classificação Verde/Amarelo/Vermelho baseada exclusivamente em regras transparentes configuradas pelo personal com base nos registros do aplicativo. A ausência de registro no app não comprova ausência presencial e não há diagnósticos clínicos ou IA preditiva.",
  };
}

export async function recordRetentionFollowUp(
  trainerId: string,
  studentId: string,
  actorUserId: string,
  input: {
    category: string;
    alertCategory?: string | null;
    channel: string;
    summary: string;
    outcome?: string | null;
    internalNotes?: string | null;
    nextActionDate?: string | null;
    status?: string;
  },
): Promise<RetentionFollowUpDTO> {
  await assertTrainerOwnsStudent(trainerId, studentId, actorUserId);

  let parsedNextAction: Date | null = null;
  if (input.nextActionDate) {
    const dt = new Date(input.nextActionDate);
    if (!Number.isNaN(dt.getTime())) {
      parsedNextAction = dt;
    }
  }

  const created = await db.retentionFollowUp.create({
    data: {
      trainerId,
      studentId,
      category: input.category.trim().slice(0, 60),
      alertCategory: input.alertCategory?.trim().slice(0, 60) || null,
      channel: input.channel.trim().slice(0, 40),
      summary: input.summary.trim().slice(0, 500),
      outcome: input.outcome?.trim().slice(0, 300) || null,
      internalNotes: input.internalNotes?.trim().slice(0, 600) || null,
      status: input.status === "RESOLVED" ? "RESOLVED" : "OPEN",
      resolvedAt: input.status === "RESOLVED" ? new Date() : null,
      nextActionDate: parsedNextAction,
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
      status: created.status,
    },
  });

  return {
    id: created.id,
    studentId: created.studentId,
    studentName: created.student.user.name,
    category: created.category,
    alertCategory: created.alertCategory,
    channel: created.channel,
    summary: created.summary,
    outcome: created.outcome,
    internalNotes: created.internalNotes,
    status: created.status,
    nextActionDate: created.nextActionDate
      ? created.nextActionDate.toISOString()
      : null,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function resolveRetentionAlert(
  trainerId: string,
  studentId: string,
  actorUserId: string,
  input: {
    category: string;
    eventKey: string;
    note?: string | null;
  },
) {
  await assertTrainerOwnsStudent(trainerId, studentId, actorUserId);

  const saved = await db.retentionAlertResolution.upsert({
    where: {
      trainerId_studentId_eventKey: {
        trainerId,
        studentId,
        eventKey: input.eventKey.trim().slice(0, 140),
      },
    },
    update: {
      note: input.note?.trim().slice(0, 300) || null,
      resolvedByUserId: actorUserId,
      resolvedAt: new Date(),
    },
    create: {
      trainerId,
      studentId,
      category: input.category.trim().slice(0, 60),
      eventKey: input.eventKey.trim().slice(0, 140),
      note: input.note?.trim().slice(0, 300) || null,
      resolvedByUserId: actorUserId,
    },
  });

  await recordAuditLog({
    actorUserId,
    trainerId,
    action: "RETENTION_ALERT_RESOLVED",
    entityType: "RetentionAlertResolution",
    entityId: saved.id,
    metadata: { studentId, category: saved.category, eventKey: saved.eventKey },
  });

  return saved;
}
