import { blockDates } from "./dates";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { createNotification } from "@/modules/notifications/service";
import { assertTrainerOwnsStudent, HttpError } from "@/modules/tenant/guard";

export async function createPeriodizationPlan(
  trainerId: string,
  actorUserId: string,
  input: {
    replacesId?: string;
    studentId: string;
    name: string;
    goal?: string | null;
    startsAt: string;
    endsAt: string;
    notes?: string | null;
    blocks?: Array<{
      title: string;
      phaseType: string;
      startsAt: string;
      endsAt: string;
      daysOfWeek?: number[];
      workoutPlanId?: string | null;
      goal?: string | null;
      notes?: string | null;
    }>;
  },
) {
  await assertTrainerOwnsStudent(trainerId, input.studentId);
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt < startsAt) {
    throw new HttpError(400, "INVALID_DATE_RANGE", "A data final deve ser igual ou posterior à inicial.");
  }
  // M-04: valida datas dos blocos e posse de workoutPlanId
  for (const b of input.blocks ?? []) {
    const bs = new Date(b.startsAt);
    const be = new Date(b.endsAt);
    if (Number.isNaN(bs.getTime()) || Number.isNaN(be.getTime()) || be < bs || bs < startsAt || be > endsAt ||
      +be - +bs > 366 * 86400000 || !blockDates(bs, be, b.daysOfWeek ?? []).length) {
      throw new HttpError(400, "INVALID_BLOCK_DATE_RANGE", `Período inválido no bloco "${b.title}".`);
    }
    if (b.workoutPlanId) {
      const wp = await db.workoutPlan.findUnique({ where: { id: b.workoutPlanId } });
      if (!wp || wp.trainerId !== trainerId || wp.studentId !== input.studentId) {
        throw new HttpError(403, "FORBIDDEN_WORKOUT_PLAN", "Ficha vinculada ao bloco não pertence a este aluno.");
      }
    }
  }

  return db.$transaction(async tx => {
  let fromDate: string | undefined;
  if (input.replacesId) {
    const prior = await tx.periodizationPlan.updateMany({
      where: {
        id: input.replacesId,
        status: "ACTIVE",
        createdByUserId: actorUserId,
        studentId: input.studentId,
        student: { user:{isActive:true},trainerLinks: { some: { trainerId, status: "ACTIVE" } } },
      },
      data: { status: "ARCHIVED" },
    });
    if (!prior.count)
      throw new HttpError(409, "STALE_PLAN", "Este ciclo não está disponível para revisão. Atualize a página.");
    const student = await tx.studentProfile.findUniqueOrThrow({
      where: { id: input.studentId }, select: { timezone: true },
    });
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: student.timezone }).format(new Date());
    fromDate = new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10);
    if (!input.blocks?.some(b => blockDates(new Date(b.startsAt), new Date(b.endsAt), b.daysOfWeek ?? [])
      .some(date => date > today)))
      throw new HttpError(400, "NO_FUTURE_ACTIVITY", "A revisão precisa incluir pelo menos uma atividade futura.");
    const future = {
      trainerId, studentId: input.studentId,
      metadataJson: { path: ["periodizationPlanId"], equals: input.replacesId },
      scheduledDate: { gt: today },
    };
    if (await tx.routineScheduledItem.count({where:{...future,status:{notIn:["PENDING","CANCELLED"]}}}))
      throw new HttpError(409, "ROUTINE_PROGRESS", "Existem atividades futuras com progresso ou alterações. Revise a rotina antes de reagendar.");
    await tx.routineScheduledItem.updateMany({
      where: { ...future, status: "PENDING" },
      data: { status: "CANCELLED" },
    });
  }
  const plan = await tx.periodizationPlan.create({
    data: {
      studentId: input.studentId,
      createdByUserId: actorUserId,
      name: input.name.trim().slice(0, 140),
      goal: input.goal?.trim() || null,
      startsAt,
      endsAt,
      notes: input.notes?.trim() || null,
      status: "ACTIVE",
      blocks: input.blocks?.length
        ? {
            create: input.blocks.map((b, idx) => ({
              title: b.title.trim().slice(0, 120),
              phaseType: b.phaseType,
              startsAt: new Date(b.startsAt),
              endsAt: new Date(b.endsAt),
              daysOfWeek: b.daysOfWeek ?? [],
              workoutPlanId: b.workoutPlanId ?? null,
              goal: b.goal?.trim() || null,
              notes: b.notes?.trim() || null,
              orderIndex: idx,
            })),
          }
        : undefined,
    },
    include: { blocks: { orderBy: { orderIndex: "asc" } } },
  });

  // Integra os blocos diretamente com a aba Minha Rotina (sem duplicar itens existentes)
  await syncPeriodizationToRoutine(plan.id, trainerId, tx, fromDate);
  return plan;
  });
}

export async function syncPeriodizationToRoutine(periodizationPlanId: string, trainerId?: string | null, tx: Prisma.TransactionClient = db, fromDate?: string) {
  const plan = await tx.periodizationPlan.findUnique({
    where: { id: periodizationPlanId },
    include: { blocks: { orderBy: { orderIndex: "asc" } } },
  });
  if (!plan || plan.status !== 'ACTIVE') return 0;

  let createdCount = 0;
  for (const block of plan.blocks) {
    const dates = blockDates(block.startsAt, block.endsAt, block.daysOfWeek).filter(date => !fromDate || date >= fromDate);
    const result = await tx.routineScheduledItem.createMany({
      data: dates.map(scheduledDate => ({
        id: "period-" + block.id + "-" + scheduledDate,
        studentId: plan.studentId, trainerId: trainerId ?? null,
        type: block.phaseType === "ASSESSMENT" ? "PHYSICAL_ASSESSMENT" as const : "HABIT" as const,
        title: block.title,
        description: [plan.name, block.goal, block.notes].filter(Boolean).join(" • "),
        scheduledDate,
        metadataJson: { source:"PERIODIZATION_BLOCK", blockId:block.id, periodizationPlanId:plan.id, workoutPlanId:block.workoutPlanId }
      })),
      skipDuplicates:true,
    });
    createdCount += result.count;
  }
  return createdCount;
}

export async function listPeriodizationPlans(trainerId: string, studentId?: string) {
  const ownedStudentIds = studentId
    ? [studentId]
    : (
        await db.trainerStudent.findMany({
          where: { trainerId, status: "ACTIVE" },
          select: { studentId: true },
        })
      ).map((l) => l.studentId);

  if (studentId) {
    await assertTrainerOwnsStudent(trainerId, studentId);
  }

  return db.periodizationPlan.findMany({
    where: { status: 'ACTIVE', studentId: { in: ownedStudentIds }, creator: { trainerProfile: { id: trainerId } } },
    include: {
      student: { select: { id: true, user: { select: { name: true } } } },
      blocks: { orderBy: [{ orderIndex: "asc" }, { startsAt: "asc" }] },
    },
    orderBy: { startsAt: "desc" },
  });
}

export async function scheduleWorkoutPlanPublication(params: {
  trainerId: string;
  planId: string;
  scheduledPublishAt: string;
  approvedForScheduledPublish: boolean;
}) {
  const plan = await db.workoutPlan.findUnique({ where: { id: params.planId } });
  if (!plan || plan.trainerId !== params.trainerId) {
    throw new HttpError(403, "FORBIDDEN_PLAN", "Ficha não encontrada.");
  }
  if (plan.status !== "DRAFT" || !Number.isFinite(Date.parse(params.scheduledPublishAt)))
    throw new HttpError(400, "INVALID_SCHEDULE", "Informe data válida e ficha em rascunho.");
  await assertTrainerOwnsStudent(params.trainerId, plan.studentId);
  return db.workoutPlan.update({
    where: { id: plan.id, status: "DRAFT", updatedAt: plan.updatedAt },
    data: {
      scheduledPublishAt: new Date(params.scheduledPublishAt),
      approvedForScheduledPublish: params.approvedForScheduledPublish,
    },
  });
}

/**
 * Publica automaticamente apenas fichas previamente APROVADAS pelo personal.
 * Nunca aumenta cargas ou intensidade automaticamente.
 */
export async function publishDueScheduledPlans(trainerId?: string, studentId?: string) {
  const now = new Date();
  const duePlans = await db.workoutPlan.findMany({
    where: {
      status: "DRAFT",
      approvedForScheduledPublish: true,
      scheduledPublishAt: { lte: now },
      ...(trainerId ? { trainerId } : {}),
      ...(studentId ? { studentId } : {}),
    },
    include: { student: { select: { userId: true } } },
  });

  const publishedIds: string[] = [];
  for (const plan of duePlans) {
    const claimed = await db.workoutPlan.updateMany({
      where: { id: plan.id, status: "DRAFT", approvedForScheduledPublish: true,
        updatedAt: plan.updatedAt, scheduledPublishAt: { lte: now },
        trainer: { approvalStatus: "APPROVED",user:{isActive:true} },
          OR:[{endsAt:null},{endsAt:{gte:now}}],
        student: { trainerLinks: { some: { trainerId: plan.trainerId, status: "ACTIVE" } } },
        days: { some: { exercises: { some: {} } } },
      },
      data: {
        status: "PUBLISHED",
        isActive: true,
        publishedAt: now,
      },
    });
    if (claimed.count === 1) {
      publishedIds.push(plan.id);
      await createNotification({
        userId: plan.student.userId,
        type: "SCHEDULED_PLAN_PUBLISHED",
        title: "Nova ficha liberada!",
        body: "Seu planejamento tem uma atualização disponível.",
        linkUrl: "/app/treinos",
        dedupeKey: `sched-pub:${plan.id}`,
      }).catch(() => {});
    }
  }
  return { count: publishedIds.length, publishedIds };
}
