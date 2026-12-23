import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { addDaysToLocalDate, formatLocalDate, normalizeTimezone } from "@/lib/timezone";
import { getHealthDataAccess } from "@/modules/body-evolution/access";
import { createNotification } from "@/modules/notifications/service";
import {
  assertNutritionistOwnsPatient,
  assertTrainerOwnsStudent,
  HttpError,
} from "@/modules/tenant/guard";
import {
  buildRaioXRules,
  evaluateStrengthFollowUp,
  isStrengthAlarm,
  RAIO_X_LIMITS,
  RAIO_X_RULES,
  summarizeRaioX,
  type ProteinDay,
  type RaioXInput,
  type RaioXRole,
  type RaioXRule,
  type RaioXRuleKey,
  type StrengthFollowUp,
} from "./engine";

const FOLLOW_UP_CATEGORY = "RAIO_X";
export const RAIO_X_ACTIONS = ["ADJUSTED", "DISMISSED"] as const;
export type RaioXAction = (typeof RAIO_X_ACTIONS)[number];

export interface RaioXViewer {
  role: RaioXRole;
  professionalId: string;
  userId: string;
}

export interface RaioXRuleDTO extends RaioXRule {
  lastAction: { action: RaioXAction; byRole: RaioXRole; at: string } | null;
}

export interface RaioXFollowUpDTO extends StrengthFollowUp {
  adjustedOn: string;
  /** O que foi ajustado e por quem, ex.: "Proteína (nutricionista)". */
  adjustments: Array<{ title: string; byRole: RaioXRole }>;
}

export interface RaioXDTO {
  studentId: string;
  periodStart: string;
  periodEnd: string;
  summary: string;
  /** Peso e força caindo juntos. */
  strengthAlarm: boolean;
  rules: RaioXRuleDTO[];
  /** Resultado dos ajustes: o mais recente em espera e o mais recente já medido. */
  followUps: RaioXFollowUpDTO[];
  hasOtherProfessional: boolean;
  /** Só para o nutricionista. */
  goals: { planId: string; proteinGrams: number | null; maxWeeklyLossPct: number | null } | null;
}

export async function assertViewer(viewer: RaioXViewer, studentId: string) {
  const link =
    viewer.role === "TRAINER"
      ? await assertTrainerOwnsStudent(viewer.professionalId, studentId, viewer.userId)
      : await assertNutritionistOwnsPatient(viewer.professionalId, studentId, viewer.userId);
  return link;
}

function positive(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

/** Planos publicados de nutricionistas com vínculo ativo, do mais novo ao mais antigo. */
async function loadPlans(viewer: RaioXViewer, studentId: string) {
  return db.mealPlan.findMany({
    where: {
      studentId,
      publishedAt: { not: null },
      nutritionist: { patientLinks: { some: { studentId, status: "ACTIVE" } } },
      ...(viewer.role === "NUTRITIONIST" ? { nutritionistId: viewer.professionalId } : {}),
    },
    orderBy: { publishedAt: "desc" },
    select: { id: true, status: true, targetsJson: true },
  });
}

function readGoal(plans: Array<{ targetsJson: unknown }>, key: string): number | null {
  // A meta vale até ser trocada: um plano novo sem meta herda a do anterior.
  for (const p of plans) {
    const value = positive((p.targetsJson as Record<string, unknown> | null)?.[key]);
    if (value) return value;
  }
  return null;
}

async function loadStrength(studentId: string, trainerId: string | null, since: string, tz: string) {
  const rows = await db.workoutSession.findMany({
    where: {
      studentId,
      ...(trainerId ? { trainerId } : {}),
      status: { in: ["COMPLETED", "PARTIALLY_COMPLETED"] },
      // Treino curto usa menos carga de propósito e não conta como queda de força.
      sessionMode: "NORMAL",
      startedAt: { gte: new Date(`${since}T00:00:00Z`) },
    },
    select: {
      startedAt: true,
      exercises: {
        select: {
          exerciseId: true,
          exerciseNameSnapshot: true,
          equipmentSnapshot: true,
          sets: { where: { completed: true }, select: { loadKg: true, reps: true } },
        },
      },
    },
  });
  return rows
    .map((s) => ({
      date: formatLocalDate(s.startedAt, tz),
      exercises: s.exercises.map((e) => ({
        key: `${e.exerciseId ?? e.exerciseNameSnapshot}::${e.equipmentSnapshot}`,
        name: e.exerciseNameSnapshot,
        sets: e.sets,
      })),
    }))
    .filter((s) => s.date >= since);
}

async function loadProteinDays(
  viewer: RaioXViewer,
  studentId: string,
  from: string,
  to: string,
): Promise<ProteinDay[]> {
  const logs = await db.mealLog.findMany({
    where: {
      studentId,
      localDate: { gte: from, lt: to },
      status: { in: ["COMPLETED", "PARTIAL", "SKIPPED"] },
      ...(viewer.role === "NUTRITIONIST"
        ? {
            OR: [{ mealPlan: { nutritionistId: viewer.professionalId } }, { mealPlanId: null }],
          }
        : {}),
    },
    select: {
      localDate: true,
      status: true,
      consumedTotalsJson: true,
      mealPlan: { select: { _count: { select: { meals: true } } } },
    },
  });
  const days = new Map<string, ProteinDay>();
  for (const log of logs) {
    const day = days.get(log.localDate) ?? {
      loggedMeals: 0,
      plannedMeals: 3,
      complete: true,
      proteinGrams: 0,
    };
    day.loggedMeals += 1;
    day.plannedMeals = Math.max(day.plannedMeals, log.mealPlan?._count.meals ?? 0);
    if (log.status !== "SKIPPED") {
      const totals = log.consumedTotalsJson as {
        proteinGrams?: number;
        hasCompleteComposition?: boolean;
      } | null;
      if (totals?.hasCompleteComposition && typeof totals.proteinGrams === "number") {
        day.proteinGrams += totals.proteinGrams;
      } else {
        day.complete = false;
      }
    }
    days.set(log.localDate, day);
  }
  return [...days.values()];
}

async function loadLastActions(studentId: string, since: Date) {
  const [trainer, nutri] = await Promise.all([
    db.retentionFollowUp.findMany({
      where: { studentId, category: FOLLOW_UP_CATEGORY, createdAt: { gte: since } },
      orderBy: { createdAt: "desc" },
      select: { trainerId: true, alertCategory: true, outcome: true, createdAt: true },
    }),
    db.nutritionistFollowUp.findMany({
      where: {
        studentId,
        category: { startsWith: `${FOLLOW_UP_CATEGORY}:` },
        createdAt: { gte: since },
      },
      orderBy: { createdAt: "desc" },
      select: { nutritionistId: true, category: true, outcome: true, createdAt: true },
    }),
  ]);
  return [
    ...trainer.map((t) => ({
      role: "TRAINER" as const,
      professionalId: t.trainerId,
      rule: t.alertCategory,
      action: t.outcome as RaioXAction,
      at: t.createdAt,
    })),
    ...nutri.map((n) => ({
      role: "NUTRITIONIST" as const,
      professionalId: n.nutritionistId,
      rule: n.category.slice(FOLLOW_UP_CATEGORY.length + 1),
      action: n.outcome as RaioXAction,
      at: n.createdAt,
    })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
}

async function findOtherProfessionals(viewer: RaioXViewer, studentId: string) {
  if (viewer.role === "TRAINER") {
    const links = await db.nutritionistPatient.findMany({
      where: { studentId, status: "ACTIVE", nutritionist: { approvalStatus: "APPROVED" } },
      select: { nutritionist: { select: { userId: true } } },
    });
    return links.map((l) => l.nutritionist.userId).filter((id) => id !== viewer.userId);
  }
  const links = await db.trainerStudent.findMany({
    where: { studentId, status: "ACTIVE", trainer: { approvalStatus: "APPROVED" } },
    select: { trainer: { select: { userId: true } } },
  });
  return links.map((l) => l.trainer.userId).filter((id) => id !== viewer.userId);
}

export async function getRaioX(
  viewer: RaioXViewer,
  studentId: string,
  now: Date = new Date(),
): Promise<RaioXDTO> {
  await assertViewer(viewer, studentId);
  const isTrainer = viewer.role === "TRAINER";
  const [student, access] = await Promise.all([
    db.studentProfile.findUniqueOrThrow({
      where: { id: studentId },
      select: { timezone: true },
    }),
    getHealthDataAccess(studentId, viewer.role, viewer.professionalId),
  ]);
  const tz = normalizeTimezone(student.timezone);
  const today = formatLocalDate(now, tz);
  const currentStart = addDaysToLocalDate(today, -(RAIO_X_LIMITS.windowDays - 1));
  const previousStart = addDaysToLocalDate(currentStart, -RAIO_X_LIMITS.windowDays);

  // Cada um vê sempre o próprio trabalho; o resto depende da autorização do aluno.
  const canTraining = isTrainer || access.training;
  const canNutrition = !isTrainer || access.nutrition;
  const handledSince = new Date(now.getTime() - RAIO_X_LIMITS.handledDays * 86_400_000);
  const actions = await loadLastActions(
    studentId,
    new Date(now.getTime() - RAIO_X_LIMITS.followUpMaxDays * 86_400_000),
  );
  const adjustments = actions
    .filter((a) => a.action === "ADJUSTED")
    .map((a) => ({ ...a, on: formatLocalDate(a.at, tz) }));
  const oldestAdjustment = adjustments[adjustments.length - 1]?.on;
  const followUpStart = oldestAdjustment
    ? addDaysToLocalDate(oldestAdjustment, -RAIO_X_LIMITS.windowDays)
    : previousStart;
  const strengthSince = followUpStart < previousStart ? followUpStart : previousStart;

  const [plans, allStrength, proteinDays, runs, checkIns, weights, others] =
    await Promise.all([
      loadPlans(viewer, studentId),
      canTraining
        ? loadStrength(studentId, isTrainer ? viewer.professionalId : null, strengthSince, tz)
        : null,
      // O dia de hoje fica fora: ele ainda está incompleto.
      canNutrition ? loadProteinDays(viewer, studentId, currentStart, today) : null,
      canTraining
        ? db.runningSession.findMany({
            where: {
              studentId,
              status: "COMPLETED",
              dataReliabilityFlag: "VERIFIED",
              localDate: { gte: previousStart, lte: today },
              ...(isTrainer
                ? { trainerId: viewer.professionalId }
                : { shareWithNutritionist: true }),
            },
            select: { localDate: true, distanceKm: true },
          })
        : null,
      access.sleep
        ? db.dailyCheckIn.findMany({
            where: {
              studentId,
              shareWithTrainer: true,
              sleepHours: { not: null },
              localDate: { gte: currentStart, lte: today },
            },
            select: { sleepHours: true },
          })
        : null,
      access.weight
        ? db.bodyAssessment.findMany({
            where: {
              studentId,
              deletedAt: null,
              needsUserConfirmation: false,
              localDate: { gte: currentStart, lte: today },
            },
            select: { localDate: true, weightKg: true },
          })
        : null,
      findOtherProfessionals(viewer, studentId),
    ]);

  const input: RaioXInput = {
    currentStart,
    strength: allStrength && allStrength.filter((s) => s.date >= previousStart),
    protein: proteinDays && {
      targetGrams: readGoal(plans, "proteinGrams"),
      days: proteinDays,
    },
    running: runs && runs.map((r) => ({ date: r.localDate, distanceKm: r.distanceKm })),
    sleepHours: checkIns && checkIns.map((c) => c.sleepHours as number),
    weight: weights && {
      maxWeeklyLossPct: readGoal(plans, "maxWeeklyLossPct"),
      readings: weights.map((w) => ({ date: w.localDate, weightKg: w.weightKg })),
    },
  };

  const rules: RaioXRuleDTO[] = buildRaioXRules(input).map((rule) => {
    if (rule.status !== "ALERT") return { ...rule, lastAction: null };
    const forRule = actions.filter((a) => a.rule === rule.key && a.at >= handledSince);
    const mine = forRule.find(
      (a) => a.role === viewer.role && a.professionalId === viewer.professionalId,
    );
    const last = mine ?? forRule[0];
    return {
      ...rule,
      status: mine ? "HANDLED" : "ALERT",
      lastAction: last
        ? { action: last.action, byRole: last.role, at: last.at.toISOString() }
        : null,
    };
  });

  // Só acompanha quem pode ver a força, e só cita ajustes de dados liberados para esta pessoa.
  const followUps: RaioXFollowUpDTO[] = [];
  if (allStrength) {
    const visible = adjustments.flatMap((a) => {
      const rule = rules.find((r) => r.key === a.rule);
      return rule && rule.status !== "NOT_SHARED" ? [{ ...a, title: rule.title }] : [];
    });
    for (const adjustedOn of [...new Set(visible.map((a) => a.on))]) {
      const result = evaluateStrengthFollowUp(allStrength, adjustedOn, today);
      const waiting = result.status === "WAITING";
      if (followUps.some((f) => (f.status === "WAITING") === waiting)) continue;
      const items = new Map(
        visible
          .filter((a) => a.on === adjustedOn)
          .map((a) => [`${a.rule}:${a.role}`, { title: a.title, byRole: a.role }]),
      );
      followUps.push({ ...result, adjustedOn, adjustments: [...items.values()] });
    }
  }

  const activePlan = plans.find((p) => p.status === "PUBLISHED");
  return {
    studentId,
    periodStart: currentStart,
    periodEnd: today,
    summary: summarizeRaioX(rules),
    strengthAlarm: isStrengthAlarm(rules, input.weight?.readings ?? null),
    rules,
    followUps,
    hasOtherProfessional: others.length > 0,
    goals:
      !isTrainer && activePlan
        ? {
            planId: activePlan.id,
            proteinGrams: readGoal(plans, "proteinGrams"),
            maxWeeklyLossPct: readGoal(plans, "maxWeeklyLossPct"),
          }
        : null,
  };
}

async function requireAlert(viewer: RaioXViewer, studentId: string, key: RaioXRuleKey) {
  const data = await getRaioX(viewer, studentId);
  const rule = data.rules.find((r) => r.key === key);
  if (!rule || (rule.status !== "ALERT" && rule.status !== "HANDLED")) {
    throw new HttpError(409, "RAIO_X_RULE_NOT_ACTIVE", "Este ponto de atenção não está mais ativo.");
  }
  return rule;
}

export async function resolveRaioXRule(
  viewer: RaioXViewer,
  studentId: string,
  key: RaioXRuleKey,
  action: RaioXAction,
) {
  const rule = await requireAlert(viewer, studentId, key);
  const summary = `Raio-X · ${rule.title}: ${action === "ADJUSTED" ? "ajustado" : "descartado"}`;
  if (viewer.role === "TRAINER") {
    await db.retentionFollowUp.create({
      data: {
        trainerId: viewer.professionalId,
        studentId,
        category: FOLLOW_UP_CATEGORY,
        alertCategory: key,
        channel: "APP",
        summary,
        outcome: action,
        status: "RESOLVED",
        resolvedAt: new Date(),
      },
    });
  } else {
    await db.nutritionistFollowUp.create({
      data: {
        nutritionistId: viewer.professionalId,
        studentId,
        category: `${FOLLOW_UP_CATEGORY}:${key}`,
        channel: "APP",
        summary,
        outcome: action,
      },
    });
  }
  await audit(viewer, studentId, "RAIO_X_RULE_RESOLVED", { rule: key, action });
}

/** Avisa o outro profissional sem levar números de saúde na notificação. */
export async function notifyOtherProfessional(
  viewer: RaioXViewer,
  studentId: string,
  key: RaioXRuleKey,
): Promise<{ notified: number }> {
  const rule = await requireAlert(viewer, studentId, key);
  const [recipients, student, sender] = await Promise.all([
    findOtherProfessionals(viewer, studentId),
    db.studentProfile.findUniqueOrThrow({
      where: { id: studentId },
      select: { user: { select: { name: true } } },
    }),
    db.user.findUniqueOrThrow({ where: { id: viewer.userId }, select: { name: true } }),
  ]);
  if (recipients.length === 0) {
    throw new HttpError(
      409,
      "NO_OTHER_PROFESSIONAL",
      "Este aluno não tem outro profissional vinculado para avisar.",
    );
  }
  const today = formatLocalDate(new Date());
  for (const userId of recipients) {
    await createNotification({
      userId,
      type: "CARE_TEAM_NOTICE",
      title: `Raio-X de ${student.user.name}`,
      body: `${sender.name} pediu sua atenção em: ${rule.title}. Abra o Raio-X do aluno para ver.`,
      linkUrl:
        viewer.role === "TRAINER"
          ? `/nutri/pacientes/${studentId}`
          : `/personal/alunos/${studentId}`,
      dedupeKey: `raio-x:${key}:${studentId}:${viewer.userId}:${userId}:${today}`,
    });
  }
  await audit(viewer, studentId, "RAIO_X_COLLEAGUE_NOTIFIED", { rule: key });
  return { notified: recipients.length };
}

/** Pede ao aluno a liberação dos dados. No máximo um pedido por semana. */
export async function requestRaioXAccess(viewer: RaioXViewer, studentId: string) {
  await assertViewer(viewer, studentId);
  const [student, sender] = await Promise.all([
    db.studentProfile.findUniqueOrThrow({ where: { id: studentId }, select: { userId: true } }),
    db.user.findUniqueOrThrow({ where: { id: viewer.userId }, select: { name: true } }),
  ]);
  const week = Math.floor(Date.now() / (7 * 86_400_000));
  const result = await createNotification({
    userId: student.userId,
    type: "CARE_TEAM_NOTICE",
    title: "Pedido para ver seus dados",
    body: `${sender.name} pediu acesso a dados do seu acompanhamento. Você escolhe o que liberar e pode bloquear quando quiser.`,
    linkUrl: "/app/evolucao-corporal?tab=dispositivos#privacidade",
    dedupeKey: `raio-x-access:${studentId}:${viewer.userId}:${week}`,
  });
  return { sent: result.created };
}

export async function updateRaioXGoals(
  viewer: RaioXViewer,
  studentId: string,
  goals: { proteinGrams: number | null; maxWeeklyLossPct: number | null },
) {
  if (viewer.role !== "NUTRITIONIST") {
    throw new HttpError(403, "FORBIDDEN_ROLE", "Somente o nutricionista define estas metas.");
  }
  await assertViewer(viewer, studentId);
  const plans = (await loadPlans(viewer, studentId)).filter((p) => p.status === "PUBLISHED");
  if (plans.length === 0) {
    throw new HttpError(409, "NO_ACTIVE_PLAN", "Publique um plano alimentar antes de definir metas.");
  }
  const current = (plans[0].targetsJson ?? {}) as Record<string, unknown>;
  await db.mealPlan.update({
    where: { id: plans[0].id },
    data: { targetsJson: { ...current, ...goals } as Prisma.InputJsonValue },
  });
  await audit(viewer, studentId, "RAIO_X_GOALS_UPDATED", { planId: plans[0].id });
}

async function audit(
  viewer: RaioXViewer,
  studentId: string,
  action: string,
  metadata: Record<string, string>,
) {
  await recordAuditLog({
    actorUserId: viewer.userId,
    trainerId: viewer.role === "TRAINER" ? viewer.professionalId : null,
    action,
    entityType: "StudentProfile",
    entityId: studentId,
    metadata,
  });
}

export { RAIO_X_RULES };
