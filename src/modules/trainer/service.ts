import type {AdvancedPrescription} from "@/modules/biomechanics/prescription";
import {PROTECTED_BLOCK_METHODS} from "@/modules/biomechanics/training-methods";
import type { LinkStatus, PlanStatus, Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { generateOpaqueToken, hashPassword } from "@/lib/crypto";
import { db } from "@/lib/db";
import { assertCanAddActiveStudent } from "@/modules/billing/entitlements";
import {
  getHealthDataAccess,
  listStudentsSharingWeight,
} from "@/modules/body-evolution/access";
import { createNotification } from "@/modules/notifications/service";
import { buildProtocolHistoryReport } from "@/modules/workouts/protocol-history";
import {
  assertTrainerOwnsPlan,
  assertTrainerOwnsStudent,
  HttpError,
} from "@/modules/tenant/guard";

// ─── Dashboard Real do Personal Trainer ──────────────────────────

export async function getTrainerDashboardData(trainerId: string) {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [
    activeStudentsCount,
    pausedStudentsCount,
    activePlansCount,
    draftPlansCount,
    completedSessionsTotal,
    completedSessionsLast7Days,
    completedRunsTotal,
    completedRunsLast7Days,
    draftAssessmentsCount,
    pendingScheduledAssessmentsCount,
    recentSessions,
    recentFeedbacks,
    recentInvites,
    activeLinks,
  ] = await Promise.all([
    db.trainerStudent.count({ where: { trainerId, status: "ACTIVE" } }),
    db.trainerStudent.count({ where: { trainerId, status: "PAUSED" } }),
    db.workoutPlan.count({
      where: { trainerId, status: "PUBLISHED", isActive: true },
    }),
    db.workoutPlan.count({ where: { trainerId, status: "DRAFT" } }),
    db.workoutSession.count({
      where: { trainerId, status: { in: ["COMPLETED", "PARTIALLY_COMPLETED"] } },
    }),
    db.workoutSession.count({
      where: {
        trainerId,
        status: { in: ["COMPLETED", "PARTIALLY_COMPLETED"] },
        finishedAt: { gte: sevenDaysAgo },
      },
    }),
    db.runningSession.count({
      where: { trainerId, status: "COMPLETED" },
    }),
    db.runningSession.count({
      where: {
        trainerId,
        status: "COMPLETED",
        finishedAt: { gte: sevenDaysAgo },
      },
    }),
    db.physicalAssessment.count({
      where: { trainerId, status: { in: ["DRAFT", "IN_REVIEW"] } },
    }),
    db.routineScheduledItem.count({
      where: {
        trainerId,
        type: { in: ["PHYSICAL_ASSESSMENT", "REASSESSMENT"] },
        status: "PENDING",
      },
    }),
    db.workoutSession.findMany({
      where: { trainerId },
      orderBy: { startedAt: "desc" },
      take: 6,
      include: {
        student: { include: { user: { select: { name: true } } } },
        day: { select: { label: true, name: true } },
        feedback: true,
      },
    }),
    db.workoutFeedback.findMany({
      where: { trainerId },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: {
        student: { include: { user: { select: { name: true } } } },
      },
    }),
    db.studentInvite.findMany({
      where: { trainerId },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
    db.trainerStudent.findMany({
      where: { trainerId, status: "ACTIVE" },
      include: {
        student: {
          include: {
            user: { select: { name: true, email: true } },
            workoutPlans: {
              where: { trainerId, status: "PUBLISHED", isActive: true },
              select: { id: true, name: true },
              take: 1,
            },
            workoutSessions: {
              where: { trainerId, status: { in: ["COMPLETED", "PARTIALLY_COMPLETED"] } },
              orderBy: { finishedAt: "desc" },
              take: 1,
              select: { finishedAt: true },
            },
            feedbacks: {
              where: { trainerId },
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
        },
      },
    }),
  ]);

  // Calcula alunos que precisam de acompanhamento com base em fatos reais do banco
  const studentsNeedingAttention: Array<{
    studentId: string;
    name: string;
    reason: string;
    severity: "high" | "medium";
  }> = [];

  for (const link of activeLinks) {
    const st = link.student;
    const latestFeedback = st.feedbacks[0];
    const latestSession = st.workoutSessions[0];
    const hasPublishedPlan = st.workoutPlans.length > 0;

    if (latestFeedback?.painReported) {
      studentsNeedingAttention.push({
        studentId: st.id,
        name: st.user.name,
        reason: `Relatou dor ou desconforto no treino (${latestFeedback.comment ?? "verificar feedback"}).`,
        severity: "high",
      });
      continue;
    }

    if (latestFeedback && latestFeedback.perceivedEffort >= 9) {
      studentsNeedingAttention.push({
        studentId: st.id,
        name: st.user.name,
        reason: `Esforço percebido muito elevado (RPE ${latestFeedback.perceivedEffort}/10).`,
        severity: "medium",
      });
      continue;
    }

    if (
      hasPublishedPlan &&
      (!latestSession?.finishedAt || latestSession.finishedAt < sevenDaysAgo)
    ) {
      studentsNeedingAttention.push({
        studentId: st.id,
        name: st.user.name,
        reason: latestSession?.finishedAt
          ? "Sem treinos concluídos nos últimos 7 dias."
          : "Possui ficha publicada, mas ainda não iniciou nenhuma sessão.",
        severity: "medium",
      });
    }
  }

  const recentActivities = [
    ...recentSessions.map((s) => ({
      id: `sess-${s.id}`,
      type: "SESSION" as const,
      title: `${s.student.user.name} — ${s.day?.label ?? "Treino"}`,
      subtitle:
        s.status === "COMPLETED"
          ? `Concluído · ${Math.round((s.durationSeconds ?? 0) / 60)} min · ${Math.round(s.totalVolumeKg ?? 0)} kg`
          : "Em andamento",
      createdAt: s.finishedAt ?? s.startedAt,
    })),
    ...recentFeedbacks.map((f) => ({
      id: `fb-${f.id}`,
      type: "FEEDBACK" as const,
      title: `Feedback de ${f.student.user.name}`,
      subtitle: `RPE ${f.perceivedEffort}/10 · ${f.mood}${f.painReported ? " · Relato de dor" : ""}`,
      createdAt: f.createdAt,
    })),
    ...recentInvites.map((inv) => ({
      id: `inv-${inv.id}`,
      type: "INVITE" as const,
      title: `Convite para ${inv.studentName}`,
      subtitle: inv.acceptedAt ? "Conta ativada pelo aluno" : "Aguardando ativação",
      createdAt: inv.acceptedAt ?? inv.createdAt,
    })),
  ]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 10);

  return {
    indicators: {
      activeStudentsCount,
      pausedStudentsCount,
      activePlansCount,
      draftPlansCount,
      completedSessionsTotal,
      completedSessionsLast7Days,
      completedRunsTotal,
      completedRunsLast7Days,
      pendingAssessmentsCount:
        draftAssessmentsCount + pendingScheduledAssessmentsCount,
    },
    studentsNeedingAttention,
    recentActivities,
  };
}

// ─── Gerenciamento Completo de Alunos ────────────────────────────

export async function listTrainerStudentsFull(params: {
  trainerId: string;
  q?: string;
  status?: LinkStatus | "ALL";
}) {
  const q = params.q?.trim().toLowerCase() ?? "";

  const links = await db.trainerStudent.findMany({
    where: {
      trainerId: params.trainerId,
      ...(params.status && params.status !== "ALL"
        ? { status: params.status }
        : {}),
    },
    include: {
      student: {
        include: {
          user: {
            select: { id: true, name: true, email: true, isActive: true },
          },
          workoutPlans: {
            where: { trainerId: params.trainerId, isActive: true, status: "PUBLISHED" },
            select: { id: true, name: true, version: true, publishedAt: true },
            take: 1,
          },
          workoutSessions: {
            where: { trainerId: params.trainerId, status: "COMPLETED" },
            orderBy: { finishedAt: "desc" },
            take: 1,
            select: { id: true, finishedAt: true, totalVolumeKg: true },
          },
          feedbacks: {
            where: { trainerId: params.trainerId },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
          _count: {
            select: { workoutSessions: true },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const sharingWeight = await listStudentsSharingWeight(
    links.map((l) => l.studentId),
    "TRAINER",
    params.trainerId,
  );

  return links.map((l) =>
    sharingWeight.has(l.studentId) ? l : { ...l, student: { ...l.student, weightKg: null } },
  ).filter((l) => {
    if (!q) return true;
    return (
      l.student.user.name.toLowerCase().includes(q) ||
      l.student.user.email.toLowerCase().includes(q)
    );
  });
}

export async function createTrainerStudentDirect(params: {
  trainerId: string;
  actorUserId: string;
  name: string;
  email: string;
  goal?: string;
  heightCm?: number | null;
  weightKg?: number | null;
  notes?: string;
  initialPassword?: string;
  ipAddress?: string | null;
}) {
  const normalizedEmail = params.email.trim().toLowerCase();
  const existing = await db.user.findUnique({
    where: { email: normalizedEmail },
    include: { studentProfile: true },
  });

  if (existing) {
    if (existing.role !== "STUDENT" || !existing.studentProfile) {
      throw new HttpError(
        409,
        "EMAIL_IN_USE",
        "Este e-mail pertence a uma conta que não é de aluno.",
      );
    }

    const ownExistingLink = await db.trainerStudent.findUnique({
      where: {
        trainerId_studentId: {
          trainerId: params.trainerId,
          studentId: existing.studentProfile.id,
        },
      },
    });

    if (ownExistingLink && ownExistingLink.status !== "ARCHIVED") {
      return {
        studentId: existing.studentProfile.id,
        userId: existing.id,
        email: existing.email,
        name: existing.name,
        linkStatus: ownExistingLink.status,
        temporaryPassword: null,
      };
    }

    await recordAuditLog({
      actorUserId: params.actorUserId,
      trainerId: params.trainerId,
      action: "CROSS_TENANT_ACCESS_BLOCKED",
      entityType: "StudentProfile",
      entityId: existing.studentProfile.id,
      metadata: {
        reason: "Tentativa de vincular aluno já cadastrado sem convite aceito.",
      },
      ipAddress: params.ipAddress ?? null,
    });

    throw new HttpError(
      409,
      "EXISTING_STUDENT_REQUIRES_INVITE",
      "Já existe uma conta de aluno com este e-mail. Envie um convite para que o aluno aprove o vínculo.",
    );
  }

  // H-06: valida limite comercial de alunos ativos antes de criar novo vínculo
  await assertCanAddActiveStudent(params.trainerId);

  const rawPassword = params.initialPassword?.trim() || generateOpaqueToken(6);
  const passwordHash = await hashPassword(rawPassword);

  const created = await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        name: params.name.trim(),
        role: "STUDENT",
        isActive: true,
      },
    });

    const studentProfile = await tx.studentProfile.create({
      data: {
        userId: user.id,
        goal: params.goal?.trim() || null,
        heightCm: params.heightCm ?? null,
        weightKg: params.weightKg ?? null,
        notes: params.notes?.trim() || null,
      },
    });

    await tx.trainerStudent.create({
      data: {
        trainerId: params.trainerId,
        studentId: studentProfile.id,
        status: "ACTIVE",
      },
    });

    return { user, studentProfile };
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: params.trainerId,
    action: "TRAINER_STUDENT_CREATED",
    entityType: "StudentProfile",
    entityId: created.studentProfile.id,
    metadata: { email: normalizedEmail },
    ipAddress: params.ipAddress ?? null,
  });

  return {
    studentId: created.studentProfile.id,
    userId: created.user.id,
    email: created.user.email,
    name: created.user.name,
    linkStatus: "ACTIVE" as LinkStatus,
    temporaryPassword: rawPassword,
  };
}

export async function getTrainerStudentComprehensive(params: {
  trainerId: string;
  studentId: string;
  actorUserId: string;
  ipAddress?: string | null;
}) {
  const link = await assertTrainerOwnsStudent(
    params.trainerId,
    params.studentId,
    params.actorUserId,
    params.ipAddress,
  );

  const student = await db.studentProfile.findUniqueOrThrow({
    where: { id: params.studentId },
    include: {
      user: { select: { id: true, name: true, email: true, isActive: true } },
      workoutPlans: {
        where: { trainerId: params.trainerId },
        orderBy: [{ isActive: "desc" }, { updatedAt: "desc" }],
        include: {
          days: {
            orderBy: { orderIndex: "asc" },
            include: {
              exercises: {
                orderBy: { orderIndex: "asc" },
                include: {
                  exercise: {
                    include: { primaryMuscle: true, equipment: true },
                  },
                },
              },
            },
          },
        },
      },
      workoutSessions: {
        where: { trainerId: params.trainerId },
        orderBy: { startedAt: "desc" },
        take: 120,
        include: {
          day: { select: { label: true, name: true } },
          exercises: {
            orderBy: { orderIndex: "asc" },
            include: { sets: { orderBy: { setNumber: "asc" } } },
          },
          feedback: true,
        },
      },
      feedbacks: {
        where: { trainerId: params.trainerId },
        orderBy: { createdAt: "desc" },
        take: 15,
      },
    },
  });

  // Calcula evolução real de cargas a partir das séries concluídas (SetLog)
  const progressionMap = new Map<
    string,
    {
      exerciseName: string;
      points: Array<{ date: string; maxLoadKg: number; totalVolumeKg: number }>;
    }
  >();

  const weeklyFrequencyMap = new Map<string, { weekLabel: string; count: number }>();
  let completedWorkoutsCount = 0;
  let partialWorkoutsCount = 0;

  const chronologicalSessions = [...student.workoutSessions].reverse();
  for (const sess of chronologicalSessions) {
    if (sess.status === "COMPLETED") completedWorkoutsCount += 1;
    else if (sess.status === "PARTIALLY_COMPLETED") partialWorkoutsCount += 1;

    if (sess.status === "COMPLETED" || sess.status === "PARTIALLY_COMPLETED") {
      const dt = sess.finishedAt ?? sess.startedAt;
      const ws = new Date(dt);
      const dow = ws.getUTCDay();
      ws.setUTCDate(ws.getUTCDate() + (dow === 0 ? -6 : 1 - dow));
      const weekKey = ws.toISOString().slice(0, 10);
      const weekLabel = `${weekKey.slice(8, 10)}/${weekKey.slice(5, 7)}`;
      const wEntry = weeklyFrequencyMap.get(weekKey) ?? { weekLabel, count: 0 };
      wEntry.count += 1;
      weeklyFrequencyMap.set(weekKey, wEntry);
    }

    const dateStr = (sess.finishedAt ?? sess.startedAt).toISOString().slice(0, 10);
    for (const exSess of sess.exercises) {
      if (exSess.status === "SKIPPED") continue;
      const completedSets = exSess.sets.filter((st) => st.completed);
      if (completedSets.length === 0) continue;

      const maxLoadKg = Math.max(...completedSets.map((st) => st.loadKg));
      const totalVolumeKg = completedSets.reduce(
        (sum, st) => sum + st.loadKg * st.reps,
        0,
      );

      const key = `${exSess.exerciseId ?? exSess.exerciseNameSnapshot}::${exSess.equipmentSnapshot}`;
      const entry = progressionMap.get(key) ?? {
        exerciseName: `${exSess.exerciseNameSnapshot} (${exSess.equipmentSnapshot})`,
        points: [],
      };
      entry.points.push({ date: dateStr, maxLoadKg, totalVolumeKg });
      progressionMap.set(key, entry);
    }
  }

  const protocolReport = buildProtocolHistoryReport({
    plans: student.workoutPlans.map((p) => ({
      id: p.id,
      name: p.name,
      goal: p.goal,
      version: p.version,
      status: p.status,
      isActive: p.isActive,
      startsAt: p.startsAt,
      publishedAt: p.publishedAt,
      endsAt: p.endsAt,
      days: p.days.map((d) => ({ id: d.id, label: d.label, name: d.name })),
    })),
    sessions: student.workoutSessions.map((s) => ({
      id: s.id,
      planId: s.planId,
      planName: s.planNameSnapshot ?? "Ficha de Treino",
      planVersion: s.planVersion,
      dayLabel:
        s.dayLabelSnapshot ??
        (s.day ? `${s.day.label} — ${s.day.name}` : "Treino"),
      status: s.status,
      startedAt: s.startedAt,
      finishedAt: s.finishedAt,
      durationSeconds: s.durationSeconds ?? 0,
      totalVolumeKg: s.totalVolumeKg ?? 0,
      feedback: s.feedback
        ? {
            difficultyRating: s.feedback.difficultyRating,
            mood: s.feedback.mood,
            comment: s.feedback.comment,
            painReported: s.feedback.painReported,
          }
        : null,
      exercises: s.exercises.map((ex) => ({
        id: ex.id,
        exerciseId: ex.exerciseId,
        name: ex.exerciseNameSnapshot,
        muscleGroup: ex.muscleGroupSnapshot,
        equipment: ex.equipmentSnapshot,
        status: ex.status,
        prescribedSets: ex.prescribedSets,
        prescribedReps: ex.prescribedReps,
        prescribedTargetLoadKg: ex.prescribedTargetLoadKg,
        skippedReason: ex.skippedReason,
        sets: ex.sets.map((st) => ({
          id: st.id,
          setNumber: st.setNumber,
          reps: st.reps,
          loadKg: st.loadKg,
          notes: st.notes,
          stageLabel: st.stageLabel,
          completed: st.completed,
          completedAt: st.completedAt,
        })),
      })),
    })),
  });

  const { weight: canSeeWeight } = await getHealthDataAccess(
    params.studentId,
    "TRAINER",
    params.trainerId,
  );

  return {
    linkStatus: link.status,
    canSeeWeight,
    student: canSeeWeight ? student : { ...student, weightKg: null },
    workoutStats: {
      completedCount: completedWorkoutsCount,
      partialCount: partialWorkoutsCount,
    },
    weeklyFrequency: Array.from(weeklyFrequencyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([weekStart, data]) => ({ weekStart, ...data })),
    loadProgression: Array.from(progressionMap.entries()).map(
      ([exerciseKey, data]) => ({
        exerciseKey,
        ...data,
      }),
    ),
    protocolReport,
  };
}

export async function updateTrainerStudentAndLink(params: {
  trainerId: string;
  studentId: string;
  actorUserId: string;
  name?: string;
  goal?: string | null;
  heightCm?: number | null;
  weightKg?: number | null;
  notes?: string | null;
  linkStatus?: LinkStatus;
  ipAddress?: string | null;
}) {
  const existingLink = await db.trainerStudent.findUnique({
    where: {
      trainerId_studentId: {
        trainerId: params.trainerId,
        studentId: params.studentId,
      },
    },
    include: { student: { include: { user: true } } },
  });

  if (!existingLink) {
    await recordAuditLog({
      actorUserId: params.actorUserId,
      trainerId: params.trainerId,
      action: "CROSS_TENANT_ACCESS_BLOCKED",
      entityType: "StudentProfile",
      entityId: params.studentId,
      ipAddress: params.ipAddress ?? null,
    });
    throw new HttpError(403, "FORBIDDEN_TENANT_RESOURCE", "Aluno não pertence ao seu ambiente.");
  }

  // Sem autorização do aluno, o personal não vê nem sobrescreve o peso.
  const { weight: canSeeWeight } = await getHealthDataAccess(
    params.studentId,
    "TRAINER",
    params.trainerId,
  );

  const updated = await db.$transaction(async (tx) => {
    if (params.name !== undefined) {
      await tx.user.update({
        where: { id: existingLink.student.userId },
        data: { name: params.name.trim() },
      });
    }

    const profile = await tx.studentProfile.update({
      where: { id: params.studentId },
      data: {
        goal: params.goal !== undefined ? params.goal : existingLink.student.goal,
        heightCm:
          params.heightCm !== undefined
            ? params.heightCm
            : existingLink.student.heightCm,
        weightKg:
          canSeeWeight && params.weightKg !== undefined
            ? params.weightKg
            : existingLink.student.weightKg,
        notes: params.notes !== undefined ? params.notes : existingLink.student.notes,
      },
    });

    const link = params.linkStatus
      ? await (async () => {
          if (
            existingLink.status === "ARCHIVED" &&
            params.linkStatus !== "ARCHIVED"
          ) {
            throw new HttpError(
              400,
              "ARCHIVED_LINK_REQUIRES_INVITE",
              "Vínculos arquivados exigem novo convite aceito pelo aluno.",
            );
          }
          if (
            existingLink.status !== "ACTIVE" &&
            params.linkStatus === "ACTIVE"
          ) {
            await assertCanAddActiveStudent(params.trainerId);
          }
          return tx.trainerStudent.update({
            where: { id: existingLink.id },
            data: {
              status: params.linkStatus,
              endedAt: params.linkStatus === "ARCHIVED" ? new Date() : null,
            },
          });
        })()
      : existingLink;

    return { profile, link };
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: params.trainerId,
    action: "TRAINER_STUDENT_UPDATED",
    entityType: "StudentProfile",
    entityId: params.studentId,
    metadata: { linkStatus: updated.link.status },
    ipAddress: params.ipAddress ?? null,
  });

  return canSeeWeight
    ? updated
    : { ...updated, profile: { ...updated.profile, weightKg: null } };
}

// ─── Construtor de Fichas (Rascunho, Publicação, Edição, Duplicação) ─

export interface HybridCardioPayload {
  enabled: boolean;
  mode: "RUNNING" | "WALKING" | "TREADMILL";
  targetKm?: number | null;
  targetDurationMin?: number | null;
  notes?: string | null;
}

export interface PlanDayPayload {
  label: string;
  name: string;
  dayOfWeek?: string | null;
  notes?: string | null;
  cardioConfig?: HybridCardioPayload | null;
  exercises: Array<{
    exerciseId: string;
    sets: number;
    repsRange: string;
    targetLoadKg?: number | null;
    restSeconds?: number;
    rpeTarget?: number | null;
    notes?: string | null;
    alternativeExerciseIds?: string[];
  } & AdvancedPrescription>;
}

async function assertExercisesAccessibleToTrainer(
  tx: Prisma.TransactionClient,
  trainerId: string,
  days: PlanDayPayload[],
) {
  for (const day of days) {
    for (const e of day.exercises) {
      if ((e.alternativeConfigsJson ?? []).some(a => !e.alternativeExerciseIds?.includes(a.exerciseId) || a.exerciseId===e.exerciseId)) {
        throw new HttpError(400, "INVALID_ALTERNATIVE", "Revise as alternativas autorizadas.");
      }
      if ((e.trainingMethod==="DROP_SET" || e.trainingMethod==="REST_PAUSE") &&
          (!e.methodConfigJson || (e.trainingMethod==="REST_PAUSE" && e.methodConfigJson.shortPauseSeconds<1))) {
        throw new HttpError(400,"MISSING_STAGES","Informe as sub-séries e a pausa do método.");
      }
      const method = e.trainingMethod ?? "TRADITIONAL";
      if (["BI_SET","TRI_SET","CIRCUIT","SUPER_SET"].includes(method)) {
        const group = day.exercises.filter(x=>x.blockId===e.blockId);
        if (!e.blockId || group.length<2 || (method!=="CIRCUIT" && group.length!==(method==="TRI_SET"?3:2)) ||
          group.some((x,i)=>x.trainingMethod!==method || x.sets!==e.sets || day.exercises.indexOf(x)!==day.exercises.indexOf(group[0])+i)) {
          throw new HttpError(400,"INVALID_BLOCK","Use o mesmo bloco, método e número de séries em exercícios consecutivos.");
        }
      } else if(e.blockId) throw new HttpError(400,"INVALID_BLOCK","Bloco exclusivo para sequências.");
      if(method!=="TRADITIONAL" && !e.notes?.trim()) throw new HttpError(400,"MISSING_GUIDANCE","Descreva as etapas e parâmetros do método nas observações.");
    }
  }
  const exerciseIds = Array.from(
    new Set(
      days.flatMap((d) =>
        d.exercises.flatMap((e) => [
          e.exerciseId,
          ...(e.alternativeExerciseIds ?? []),
        ]),
      ),
    ),
  );
  if (exerciseIds.length === 0) return;

  const accessibleCount = await tx.exercise.count({
    where: {
      id: { in: exerciseIds },
      isActive:true,
      OR: [{ trainerId: null,isCustom:false,organizationId:null }, { trainerId },
        {isCustom:true,organization:{isActive:true,members:{some:{role:{in:["TRAINER","MANAGER","OWNER"]},
          user:{trainerProfile:{id:trainerId,approvalStatus:"APPROVED"}}}}}}
      ],
    },
  });

  if (accessibleCount !== exerciseIds.length) {
    throw new HttpError(
      403,
      "FORBIDDEN_EXERCISE_REFERENCE",
      "Um ou mais exercícios informados não pertencem à biblioteca global nem ao seu ambiente.",
    );
  }
}

export async function createTrainerPlan(params: {
  trainerId: string;
  actorUserId: string;
  studentId: string;
  templateId?: string | null;
  name: string;
  goal?: string | null;
  status: PlanStatus;
  endsAt?: Date | null;
  days: PlanDayPayload[];
  ipAddress?: string | null;
}) {
  await assertTrainerOwnsStudent(
    params.trainerId,
    params.studentId,
    params.actorUserId,
    params.ipAddress,
  );

  const isPublishing = params.status === "PUBLISHED";
  const now = new Date();

  const plan = await db.$transaction(async (tx) => {
    await assertExercisesAccessibleToTrainer(tx, params.trainerId, params.days);
    if (isPublishing) {
      // Desativa planos publicados anteriores sem apagar histórico nem sessões
      await tx.workoutPlan.updateMany({
        where: {
          trainerId: params.trainerId,
          studentId: params.studentId,
          isActive: true,
          status: "PUBLISHED",
        },
        data: { isActive: false },
      });
    }

    return tx.workoutPlan.create({
      data: {
        trainerId: params.trainerId,
        studentId: params.studentId,
        templateId: params.templateId ?? null,
        name: params.name.trim(),
        goal: params.goal?.trim() || null,
        status: params.status,
        version: 1,
        isActive: isPublishing,
        endsAt: params.endsAt ?? null,
        publishedAt: isPublishing ? now : null,
        days: {
          create: params.days.map((d, dIdx) => ({
            label: d.label.trim(),
            name: d.name.trim(),
            dayOfWeek: d.dayOfWeek?.trim() || null,
            orderIndex: dIdx,
            notes: d.notes?.trim() || null,
            cardioConfigJson: d.cardioConfig
              ? (d.cardioConfig as unknown as Prisma.InputJsonValue)
              : undefined,
            exercises: {
              create: d.exercises.map((ex, eIdx) => ({
                exerciseId: ex.exerciseId,
                orderIndex: eIdx,
                sets: ex.sets,
                repsRange: ex.repsRange.trim(),
                targetLoadKg: ex.targetLoadKg ?? null,
                restSeconds: ex.restSeconds ?? 60,
                rpeTarget: ex.rpeTarget ?? null,
                notes: ex.notes?.trim() || null,
                alternativeExerciseIds: ex.alternativeExerciseIds ?? [],
                methodConfigJson: ex.trainingMethod==="DROP_SET" || ex.trainingMethod==="REST_PAUSE" ? ex.methodConfigJson ?? undefined : undefined,
                trainingMethod: ex.trainingMethod ?? "TRADITIONAL",
                blockId: ex.blockId ?? null,
                blockOrderLocked: PROTECTED_BLOCK_METHODS.has(ex.trainingMethod ?? ""),
                allowReorder: ex.allowReorder ?? true,
                allowSubstitution: ex.allowSubstitution ?? true,
                blockedAlternativeIds: ex.blockedAlternativeIds ?? [],
                alternativeConfigsJson: ex.alternativeConfigsJson ?? [],
              })),
            },
          })),
        },
      },
      include: {
        days: {
          orderBy: { orderIndex: "asc" },
          include: {
            exercises: {
              orderBy: { orderIndex: "asc" },
              include: { exercise: true },
            },
          },
        },
      },
    });
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: params.trainerId,
    action: isPublishing ? "WORKOUT_PLAN_PUBLISHED" : "WORKOUT_PLAN_DRAFT_SAVED",
    entityType: "WorkoutPlan",
    entityId: plan.id,
    metadata: { studentId: params.studentId, version: plan.version },
    ipAddress: params.ipAddress ?? null,
  });

  return plan;
}

export async function replaceTrainerPlanContent(params: {
  trainerId: string;
  actorUserId: string;
  planId: string;
  name?: string;
  goal?: string | null;
  endsAt?: Date | null;
  days: PlanDayPayload[];
  publishNow?: boolean;
  ipAddress?: string | null;
}) {
  const existing = await assertTrainerOwnsPlan(
    params.trainerId,
    params.planId,
    params.actorUserId,
    params.ipAddress,
  );

  const nextStatus: PlanStatus = params.publishNow
    ? "PUBLISHED"
    : existing.status;
  const shouldIncrementVersion =
    existing.status === "PUBLISHED" || params.publishNow;
  const now = new Date();

  const updated = await db.$transaction(async (tx) => {
    if (params.publishNow) {
      await tx.workoutPlan.updateMany({
        where: {
          trainerId: params.trainerId,
          studentId: existing.studentId,
          id: { not: existing.id },
          isActive: true,
          status: "PUBLISHED",
        },
        data: { isActive: false },
      });
    }

    // Remove apenas os dias prescritos atuais; WorkoutSession.dayId possui onDelete: SetNull
    // e prescriptionSnapshot + ExerciseSession preservam integralmente o histórico executado!
    await assertExercisesAccessibleToTrainer(tx, params.trainerId, params.days);
    await tx.workoutDay.deleteMany({
      where: { planId: existing.id },
    });

    return tx.workoutPlan.update({
      where: { id: existing.id },
      data: {
        name: params.name?.trim() ?? existing.name,
        goal: params.goal !== undefined ? params.goal?.trim() || null : existing.goal,
        endsAt: params.endsAt !== undefined ? params.endsAt : existing.endsAt,
        status: nextStatus,
        approvedForScheduledPublish: false,
        isActive: nextStatus === "PUBLISHED",
        publishedAt: params.publishNow
          ? now
          : existing.publishedAt,
        version: shouldIncrementVersion ? existing.version + 1 : existing.version,
        days: {
          create: params.days.map((d, dIdx) => ({
            label: d.label.trim(),
            name: d.name.trim(),
            dayOfWeek: d.dayOfWeek?.trim() || null,
            orderIndex: dIdx,
            notes: d.notes?.trim() || null,
            cardioConfigJson: d.cardioConfig
              ? (d.cardioConfig as unknown as Prisma.InputJsonValue)
              : undefined,
            exercises: {
              create: d.exercises.map((ex, eIdx) => ({
                exerciseId: ex.exerciseId,
                orderIndex: eIdx,
                sets: ex.sets,
                repsRange: ex.repsRange.trim(),
                targetLoadKg: ex.targetLoadKg ?? null,
                restSeconds: ex.restSeconds ?? 60,
                rpeTarget: ex.rpeTarget ?? null,
                notes: ex.notes?.trim() || null,
                alternativeExerciseIds: ex.alternativeExerciseIds ?? [],
                methodConfigJson: ex.trainingMethod==="DROP_SET" || ex.trainingMethod==="REST_PAUSE" ? ex.methodConfigJson ?? undefined : undefined,
                trainingMethod: ex.trainingMethod ?? "TRADITIONAL",
                blockId: ex.blockId ?? null,
                blockOrderLocked: PROTECTED_BLOCK_METHODS.has(ex.trainingMethod ?? ""),
                allowReorder: ex.allowReorder ?? true,
                allowSubstitution: ex.allowSubstitution ?? true,
                blockedAlternativeIds: ex.blockedAlternativeIds ?? [],
                alternativeConfigsJson: ex.alternativeConfigsJson ?? [],
              })),
            },
          })),
        },
      },
      include: {
        days: {
          orderBy: { orderIndex: "asc" },
          include: {
            exercises: {
              orderBy: { orderIndex: "asc" },
              include: { exercise: true },
            },
          },
        },
      },
    });
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: params.trainerId,
    action: params.publishNow ? "WORKOUT_PLAN_PUBLISHED" : "WORKOUT_PLAN_UPDATED",
    entityType: "WorkoutPlan",
    entityId: updated.id,
    metadata: { version: updated.version, status: updated.status },
    ipAddress: params.ipAddress ?? null,
  });

  return updated;
}

export async function publishTrainerPlan(params: {
  trainerId: string;
  actorUserId: string;
  planId: string;
  ipAddress?: string | null;
}) {
  const plan = await assertTrainerOwnsPlan(
    params.trainerId,
    params.planId,
    params.actorUserId,
    params.ipAddress,
  );

  const now = new Date();
  const updated = await db.$transaction(async (tx) => {
    await tx.workoutPlan.updateMany({
      where: {
        trainerId: params.trainerId,
        studentId: plan.studentId,
        id: { not: plan.id },
        isActive: true,
        status: "PUBLISHED",
      },
      data: { isActive: false },
    });

    return tx.workoutPlan.update({
      where: { id: plan.id },
      data: {
        status: "PUBLISHED",
        isActive: true,
        publishedAt: now,
        version: plan.status === "PUBLISHED" ? plan.version + 1 : plan.version,
      },
    });
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: params.trainerId,
    action: "WORKOUT_PLAN_PUBLISHED",
    entityType: "WorkoutPlan",
    entityId: updated.id,
    metadata: { version: updated.version, publishedAt: now.toISOString() },
    ipAddress: params.ipAddress ?? null,
  });

  try {
    const student = await db.studentProfile.findUnique({
      where: { id: updated.studentId },
      select: { userId: true, timezone: true },
    });
    if (student) {
      const isUpdate = updated.version > 1;
      await createNotification({
        userId: student.userId,
        trainerId: params.trainerId,
        type: isUpdate ? "WORKOUT_UPDATED" : "WORKOUT_PUBLISHED",
        title: isUpdate ? "Ficha de treino atualizada" : "Novo treino publicado",
        body: `Sua ficha "${updated.name}" (v${updated.version}) já está disponível no app.`,
        linkUrl: "/app/treinos",
        dedupeKey: `workout-plan:${updated.id}:v${updated.version}`,
        timeZone: student.timezone,
      });
    }
  } catch (notifyErr) {
    console.warn("[NOTIFY_WORKOUT_PLAN_WARNING]", notifyErr);
  }

  return updated;
}

export async function duplicateTrainerPlan(params: {
  trainerId: string;
  actorUserId: string;
  sourcePlanId: string;
  targetStudentId?: string;
  newName?: string;
  ipAddress?: string | null;
}) {
  const source = await assertTrainerOwnsPlan(
    params.trainerId,
    params.sourcePlanId,
    params.actorUserId,
    params.ipAddress,
  );

  const targetStudentId = params.targetStudentId ?? source.studentId;
  await assertTrainerOwnsStudent(
    params.trainerId,
    targetStudentId,
    params.actorUserId,
    params.ipAddress,
  );

  const fullSource = await db.workoutPlan.findUniqueOrThrow({
    where: { id: source.id },
    include: {
      days: {
        orderBy: { orderIndex: "asc" },
        include: {
          exercises: { orderBy: { orderIndex: "asc" } },
        },
      },
    },
  });

  return createTrainerPlan({
    trainerId: params.trainerId,
    actorUserId: params.actorUserId,
    studentId: targetStudentId,
    templateId: fullSource.templateId,
    name: params.newName?.trim() || `${fullSource.name} (Cópia)`,
    goal: fullSource.goal,
    status: "DRAFT",
    endsAt: fullSource.endsAt,
    days: fullSource.days.map((d) => ({
      label: d.label,
      name: d.name,
      dayOfWeek: d.dayOfWeek,
      notes: d.notes,
      exercises: d.exercises.map((ex) => ({
        exerciseId: ex.exerciseId,
        sets: ex.sets,
        repsRange: ex.repsRange,
        targetLoadKg: ex.targetLoadKg,
        restSeconds: ex.restSeconds,
        rpeTarget: ex.rpeTarget,
        notes: ex.notes,
      })),
    })),
    ipAddress: params.ipAddress,
  });
}

// ─── Modelos Reutilizáveis (Templates) ───────────────────────────

export async function listTrainerTemplates(trainerId: string) {
  return db.workoutTemplate.findMany({
    where: { trainerId },
    orderBy: { updatedAt: "desc" },
  });
}

export async function createTrainerTemplate(params: {
  trainerId: string;
  actorUserId: string;
  name: string;
  description?: string | null;
  goal?: string | null;
  level?: string | null;
  days: PlanDayPayload[];
  ipAddress?: string | null;
}) {
  const created = await db.workoutTemplate.create({
    data: {
      trainerId: params.trainerId,
      name: params.name.trim(),
      description: params.description?.trim() || null,
      goal: params.goal?.trim() || null,
      level: params.level?.trim() || null,
      daysPerWeek: params.days.length,
      structureJson: { days: params.days } as unknown as Prisma.InputJsonValue,
    },
  });

  await recordAuditLog({
    actorUserId: params.actorUserId,
    trainerId: params.trainerId,
    action: "WORKOUT_TEMPLATE_CREATED",
    entityType: "WorkoutTemplate",
    entityId: created.id,
    ipAddress: params.ipAddress ?? null,
  });

  return created;
}

export async function updateTrainerTemplate(params: {
  trainerId: string;
  actorUserId: string;
  templateId: string;
  name?: string;
  description?: string | null;
  goal?: string | null;
  level?: string | null;
  days?: PlanDayPayload[];
  ipAddress?: string | null;
}) {
  const existing = await db.workoutTemplate.findUnique({
    where: { id: params.templateId },
  });

  if (!existing || existing.trainerId !== params.trainerId) {
    await recordAuditLog({
      actorUserId: params.actorUserId,
      trainerId: params.trainerId,
      action: "CROSS_TENANT_ACCESS_BLOCKED",
      entityType: "WorkoutTemplate",
      entityId: params.templateId,
      ipAddress: params.ipAddress ?? null,
    });
    throw new HttpError(403, "FORBIDDEN_TENANT_RESOURCE", "Modelo pertence a outro profissional.");
  }

  // Atualizar o modelo NUNCA altera fichas já publicadas ou geradas a partir dele
  const updated = await db.workoutTemplate.update({
    where: { id: existing.id },
    data: {
      name: params.name?.trim() ?? existing.name,
      description:
        params.description !== undefined
          ? params.description?.trim() || null
          : existing.description,
      goal: params.goal !== undefined ? params.goal?.trim() || null : existing.goal,
      level: params.level !== undefined ? params.level?.trim() || null : existing.level,
      daysPerWeek: params.days ? params.days.length : existing.daysPerWeek,
      structureJson: params.days
        ? ({ days: params.days } as unknown as Prisma.InputJsonValue)
        : (existing.structureJson as Prisma.InputJsonValue),
    },
  });

  return updated;
}

export async function deleteTrainerTemplate(params: {
  trainerId: string;
  actorUserId: string;
  templateId: string;
  ipAddress?: string | null;
}) {
  const existing = await db.workoutTemplate.findUnique({
    where: { id: params.templateId },
  });

  if (!existing || existing.trainerId !== params.trainerId) {
    throw new HttpError(403, "FORBIDDEN_TENANT_RESOURCE", "Modelo pertence a outro profissional.");
  }

  await db.workoutTemplate.delete({ where: { id: existing.id } });
  return { deleted: true };
}

export async function applyTemplateToStudent(params: {
  trainerId: string;
  actorUserId: string;
  templateId: string;
  studentId: string;
  planName?: string;
  status?: PlanStatus;
  ipAddress?: string | null;
}) {
  const template = await db.workoutTemplate.findUnique({
    where: { id: params.templateId },
  });

  if (!template || template.trainerId !== params.trainerId) {
    await recordAuditLog({
      actorUserId: params.actorUserId,
      trainerId: params.trainerId,
      action: "CROSS_TENANT_ACCESS_BLOCKED",
      entityType: "WorkoutTemplate",
      entityId: params.templateId,
      ipAddress: params.ipAddress ?? null,
    });
    throw new HttpError(403, "FORBIDDEN_TENANT_RESOURCE", "Modelo pertence a outro profissional.");
  }

  const json = template.structureJson as { days?: PlanDayPayload[] } | null;
  const days = Array.isArray(json?.days) ? json.days : [];
  if (days.length === 0) {
    throw new HttpError(
      400,
      "EMPTY_TEMPLATE",
      "Este modelo ainda não possui divisões com exercícios configurados.",
    );
  }

  return createTrainerPlan({
    trainerId: params.trainerId,
    actorUserId: params.actorUserId,
    studentId: params.studentId,
    templateId: template.id,
    name: params.planName?.trim() || template.name,
    goal: template.goal,
    status: params.status ?? "DRAFT",
    days,
    ipAddress: params.ipAddress,
  });
}
