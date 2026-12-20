import type {
  MealPlanStatus,
  MealPrescriptionModality,
  MealSlotType,
  NutritionAppointmentStatus,
  Prisma,
} from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { assertNutritionBooking } from "@/modules/clinic/schedule";
import { db } from "@/lib/db";
import {
  addDaysToLocalDate,
  formatLocalDate,
  normalizeTimezone,
} from "@/lib/timezone";
import { updateHydrationGoal } from "@/modules/hydration/service";
import { createNotification } from "@/modules/notifications/service";
import { assertNutritionistOwnsPatient, HttpError } from "@/modules/tenant/guard";
import {
  buildShoppingListFromEntries,
  checkFoodSafetyWarnings,
  validateMealPlanRules,
  type MealConfigSpec,
  type ShoppingCategoryKey,
  type ShoppingListItemDTO,
} from "./calculator";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function diffDaysFloor(from: Date, to: Date): number {
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000)));
}

// ─── Dashboard & Pacientes ───────────────────────────────────────

export async function getNutritionistDashboardData(nutritionistId: string) {
  const now = new Date();
  const today = formatLocalDate(now, "America/Sao_Paulo");
  const inSevenDays = addDaysToLocalDate(today, 7);

  const [links, activePlans, expiringPlans, appointments, retention] =
    await Promise.all([
      db.nutritionistPatient.findMany({
        where: { nutritionistId },
        select: { status: true },
      }),
      db.mealPlan.count({
        where: { nutritionistId, status: "PUBLISHED" },
      }),
      db.mealPlan.count({
        where: {
          nutritionistId,
          status: "PUBLISHED",
          validUntil: { gte: today, lte: inSevenDays },
        },
      }),
      db.nutritionAppointment.findMany({
        where: {
          nutritionistId,
          scheduledDate: { gte: today },
          status: "SCHEDULED",
        },
        orderBy: [{ scheduledDate: "asc" }, { scheduledTime: "asc" }],
        take: 10,
        include: {
          student: { select: { user: { select: { name: true } } } },
        },
      }),
      getNutritionistRetentionDashboard(nutritionistId),
    ]);

  const totalPatients = links.filter((l) => l.status !== "ARCHIVED").length;
  const activePatients = links.filter((l) => l.status === "ACTIVE").length;

  return {
    summary: {
      totalPatients,
      activePatients,
      inactivePatients: retention.summary.inactivePatients,
      activePlans,
      expiringPlans,
      scheduledAppointments: appointments.length,
      pendingFollowUps: retention.summary.patientsNeedingAttention,
    },
    upcomingAppointments: appointments.map((a) => ({
      id: a.id,
      studentId: a.studentId,
      studentName: a.student.user.name,
      title: a.title,
      scheduledDate: a.scheduledDate,
      scheduledTime: a.scheduledTime,
      status: a.status,
    })),
    attentionPatients: retention.patients.filter((p) => p.alerts.length > 0).slice(0, 6),
  };
}

export async function listNutritionistPatients(nutritionistId: string) {
  const links = await db.nutritionistPatient.findMany({
    where: { nutritionistId, status: { in: ["ACTIVE", "PAUSED"] } },
    include: {
      student: {
        include: {
          user: { select: { id: true, name: true, email: true, lastAccessAt: true } },
          mealPlans: {
            where: { nutritionistId, status: "PUBLISHED" },
            orderBy: { publishedAt: "desc" },
            take: 1,
            select: { id: true, name: true, version: true, validUntil: true },
          },
          mealLogs: {
            orderBy: { loggedAt: "desc" },
            take: 1,
            select: { localDate: true, loggedAt: true },
          },
          nutritionAnamnesis: {
            select: { allergies: true, intolerances: true, dietaryRestrictions: true },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return links.map((l) => ({
    linkId: l.id,
    linkStatus: l.status,
    studentId: l.student.id,
    name: l.student.user.name,
    email: l.student.user.email,
    goal: l.student.goal,
    lastAccessAt: l.student.user.lastAccessAt?.toISOString() ?? null,
    activePlan: l.student.mealPlans[0] ?? null,
    lastMealLogDate: l.student.mealLogs[0]?.localDate ?? null,
    hasRestrictions: Boolean(
      (l.student.nutritionAnamnesis?.allergies.length ?? 0) > 0 ||
        (l.student.nutritionAnamnesis?.intolerances.length ?? 0) > 0 ||
        (l.student.nutritionAnamnesis?.dietaryRestrictions.length ?? 0) > 0,
    ),
  }));
}

export async function getNutritionistPatientDetail(
  nutritionistId: string,
  studentId: string,
  actorUserId: string,
) {
  await assertNutritionistOwnsPatient(nutritionistId, studentId, actorUserId);

  const [student, anamnesis, plans, logs, appointments, hydrationGoal, assessments] =
    await Promise.all([
      db.studentProfile.findUniqueOrThrow({
        where: { id: studentId },
        include: {
          user: { select: { name: true, email: true, lastAccessAt: true } },
        },
      }),
      db.nutritionAnamnesis.findUnique({ where: { studentId } }),
      db.mealPlan.findMany({
        where: { nutritionistId, studentId },
        orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
        include: { meals: { orderBy: { orderIndex: "asc" } } },
      }),
      db.mealLog.findMany({
        where: {
          studentId,
          OR: [{ mealPlan: { nutritionistId } }, { mealPlanId: null }],
        },
        orderBy: { loggedAt: "desc" },
        take: 25,
      }),
      db.nutritionAppointment.findMany({
        where: { nutritionistId, studentId },
        orderBy: [{ scheduledDate: "desc" }, { scheduledTime: "desc" }],
        take: 20,
      }),
      db.hydrationGoal.findUnique({ where: { studentId } }),
      db.physicalAssessment.findMany({
        where: { studentId, status: { in: ["PUBLISHED", "SUPERSEDED"] } },
        orderBy: { assessmentDate: "desc" },
        take: 6,
        select: {
          id: true,
          assessmentDate: true,
          weightKg: true,
          heightCm: true,
          bmi: true,
          compositionJson: true,
        },
      }),
    ]);

  return {
    student: {
      id: student.id,
      name: student.user.name,
      email: student.user.email,
      goal: student.goal,
      weightKg: student.weightKg,
      heightCm: student.heightCm,
      lastAccessAt: student.user.lastAccessAt?.toISOString() ?? null,
    },
    anamnesis:
      anamnesis && anamnesis.nutritionistId === nutritionistId
        ? anamnesis
        : null,
    plans,
    recentMealLogs: logs,
    appointments,
    hydrationGoal,
    bodyAssessments: assessments,
  };
}

export async function upsertNutritionAnamnesis(
  nutritionistId: string,
  studentId: string,
  actorUserId: string,
  input: {
    goals?: string | null;
    eatingHabits?: string | null;
    dailyRoutine?: string | null;
    mealTimesJson?: Array<{ label: string; time: string }>;
    foodPreferences?: string | null;
    foodAversions?: string | null;
    dietaryRestrictions?: string[];
    allergies?: string[];
    intolerances?: string[];
    clinicalNotes?: string | null;
    medicationsSupplements?: string | null;
    professionalNotes?: string | null;
    customQuestionsJson?: Array<{ question: string; answer: string }>;
  },
) {
  await assertNutritionistOwnsPatient(nutritionistId, studentId, actorUserId);

  const existingAnamnesis = await db.nutritionAnamnesis.findUnique({
    where: { studentId },
    select: { nutritionistId: true },
  });
  if (existingAnamnesis && existingAnamnesis.nutritionistId !== nutritionistId) {
    throw new HttpError(
      403,
      "FORBIDDEN_TENANT_RESOURCE",
      "Esta anamnese clínica pertence a outro nutricionista.",
    );
  }

  const saved = await db.nutritionAnamnesis.upsert({
    where: { studentId },
    update: {
      nutritionistId,
      goals: input.goals?.trim() || null,
      eatingHabits: input.eatingHabits?.trim() || null,
      dailyRoutine: input.dailyRoutine?.trim() || null,
      mealTimesJson: (input.mealTimesJson ?? []) as unknown as Prisma.InputJsonValue,
      foodPreferences: input.foodPreferences?.trim() || null,
      foodAversions: input.foodAversions?.trim() || null,
      dietaryRestrictions: input.dietaryRestrictions ?? [],
      allergies: input.allergies ?? [],
      intolerances: input.intolerances ?? [],
      clinicalNotes: input.clinicalNotes?.trim() || null,
      medicationsSupplements: input.medicationsSupplements?.trim() || null,
      professionalNotes: input.professionalNotes?.trim() || null,
      customQuestionsJson: (input.customQuestionsJson ?? []) as unknown as Prisma.InputJsonValue,
    },
    create: {
      studentId,
      nutritionistId,
      goals: input.goals?.trim() || null,
      eatingHabits: input.eatingHabits?.trim() || null,
      dailyRoutine: input.dailyRoutine?.trim() || null,
      mealTimesJson: (input.mealTimesJson ?? []) as unknown as Prisma.InputJsonValue,
      foodPreferences: input.foodPreferences?.trim() || null,
      foodAversions: input.foodAversions?.trim() || null,
      dietaryRestrictions: input.dietaryRestrictions ?? [],
      allergies: input.allergies ?? [],
      intolerances: input.intolerances ?? [],
      clinicalNotes: input.clinicalNotes?.trim() || null,
      medicationsSupplements: input.medicationsSupplements?.trim() || null,
      professionalNotes: input.professionalNotes?.trim() || null,
      customQuestionsJson: (input.customQuestionsJson ?? []) as unknown as Prisma.InputJsonValue,
    },
  });

  await recordAuditLog({
    actorUserId,
    action: "NUTRITION_ANAMNESIS_SAVED",
    entityType: "NutritionAnamnesis",
    entityId: saved.id,
    metadata: { studentId, nutritionistId },
  });

  return saved;
}

export async function updatePatientHydrationGoalByNutritionist(
  nutritionistId: string,
  studentId: string,
  actorUserId: string,
  dailyTargetMl: number,
) {
  await assertNutritionistOwnsPatient(nutritionistId, studentId, actorUserId);
  const updated = await updateHydrationGoal(studentId, { dailyTargetMl });
  await recordAuditLog({
    actorUserId,
    action: "HYDRATION_GOAL_UPDATED_BY_NUTRITIONIST",
    entityType: "HydrationGoal",
    entityId: studentId,
    metadata: { nutritionistId, studentId, dailyTargetMl: updated.dailyTargetMl },
  });
  return updated;
}

// ─── Planos Alimentares, Versões e Modelos ───────────────────────

export interface MealPlanMealInput {
  slotType: MealSlotType;
  title: string;
  scheduledTime?: string | null;
  orderIndex: number;
  modality: MealPrescriptionModality;
  notes?: string | null;
  config: MealConfigSpec;
}

export async function createMealPlan(
  nutritionistId: string,
  actorUserId: string,
  input: {
    studentId: string;
    name: string;
    goal?: string | null;
    validFrom?: string | null;
    validUntil?: string | null;
    generalGuidelines?: string | null;
    restrictions?: string[];
    targets?: Record<string, unknown>;
    showCaloriesToStudent?: boolean;
    showMacrosToStudent?: boolean;
    status?: MealPlanStatus;
    meals: MealPlanMealInput[];
  },
) {
  await assertNutritionistOwnsPatient(nutritionistId, input.studentId, actorUserId);

  const ruleCheck = validateMealPlanRules(
    input.meals.map((m) => ({
      title: m.title,
      modality: m.modality,
      config: m.config,
    })),
  );
  if (!ruleCheck.valid && input.status === "PUBLISHED") {
    throw new HttpError(400, "INVALID_MEAL_PLAN_RULES", ruleCheck.errors.join(" "));
  }

  const anamnesis = await db.nutritionAnamnesis.findUnique({
    where: { studentId: input.studentId },
    select: { allergies: true, intolerances: true, dietaryRestrictions: true },
  });
  const warnings = checkFoodSafetyWarnings(
    input.meals.map((m) => ({ title: m.title, config: m.config })),
    {
      allergies: anamnesis?.allergies ?? [],
      intolerances: anamnesis?.intolerances ?? [],
      dietaryRestrictions: [
        ...(anamnesis?.dietaryRestrictions ?? []),
        ...(input.restrictions ?? []),
      ],
    },
  );

  const isPublished = input.status === "PUBLISHED";
  const created = await db.mealPlan.create({
    data: {
      nutritionistId,
      studentId: input.studentId,
      name: input.name.trim().slice(0, 140),
      goal: input.goal?.trim().slice(0, 200) || null,
      status: isPublished ? "PUBLISHED" : "DRAFT",
      version: 1,
      validFrom: input.validFrom || null,
      validUntil: input.validUntil || null,
      generalGuidelines: input.generalGuidelines?.trim() || null,
      restrictionsJson: (input.restrictions ?? []) as unknown as Prisma.InputJsonValue,
      targetsJson: (input.targets ?? {}) as unknown as Prisma.InputJsonValue,
      showCaloriesToStudent: Boolean(input.showCaloriesToStudent),
      showMacrosToStudent: Boolean(input.showMacrosToStudent),
      safetyWarningsJson: warnings as unknown as Prisma.InputJsonValue,
      publishedAt: isPublished ? new Date() : null,
      meals: {
        create: input.meals.map((m, idx) => ({
          slotType: m.slotType,
          title: m.title.trim().slice(0, 100),
          scheduledTime: m.scheduledTime || null,
          orderIndex: Number.isFinite(m.orderIndex) ? m.orderIndex : idx,
          modality: m.modality,
          notes: m.notes?.trim() || null,
          configJson: m.config as unknown as Prisma.InputJsonValue,
        })),
      },
    },
    include: { meals: { orderBy: { orderIndex: "asc" } } },
  });

  await recordAuditLog({
    actorUserId,
    action: isPublished ? "MEAL_PLAN_PUBLISHED" : "MEAL_PLAN_DRAFT_CREATED",
    entityType: "MealPlan",
    entityId: created.id,
    metadata: {
      studentId: input.studentId,
      nutritionistId,
      warningsCount: warnings.length,
    },
  });

  if (isPublished) {
    await notifyStudentMealPlan(created.studentId, created.name, created.version, false);
  }

  return { plan: created, safetyWarnings: warnings };
}

export async function publishMealPlan(
  nutritionistId: string,
  planId: string,
  actorUserId: string,
) {
  const existing = await db.mealPlan.findUnique({
    where: { id: planId },
    include: { meals: { orderBy: { orderIndex: "asc" } } },
  });
  if (!existing || existing.nutritionistId !== nutritionistId) {
    throw new HttpError(403, "FORBIDDEN_MEAL_PLAN", "Plano alimentar não encontrado.");
  }
  await assertNutritionistOwnsPatient(nutritionistId, existing.studentId, actorUserId);

  const ruleCheck = validateMealPlanRules(
    existing.meals.map((m) => ({
      title: m.title,
      modality: m.modality,
      config: (m.configJson ?? {}) as MealConfigSpec,
    })),
  );
  if (!ruleCheck.valid) {
    throw new HttpError(400, "INVALID_MEAL_PLAN_RULES", ruleCheck.errors.join(" "));
  }

  const anamnesisForWarnings = await db.nutritionAnamnesis.findUnique({
    where: { studentId: existing.studentId },
    select: { allergies: true, intolerances: true, dietaryRestrictions: true },
  });
  const recomputedWarnings = checkFoodSafetyWarnings(
    existing.meals.map((m) => ({
      title: m.title,
      config: (m.configJson ?? {}) as MealConfigSpec,
    })),
    {
      allergies: anamnesisForWarnings?.allergies ?? [],
      intolerances: anamnesisForWarnings?.intolerances ?? [],
      dietaryRestrictions: anamnesisForWarnings?.dietaryRestrictions ?? [],
    },
  );

  const nextVersion = existing.publishedAt ? existing.version + 1 : existing.version;
  const updated = await db.mealPlan.update({
    where: { id: planId },
    data: {
      status: "PUBLISHED",
      version: nextVersion,
      publishedAt: new Date(),
      safetyWarningsJson: recomputedWarnings as unknown as Prisma.InputJsonValue,
    },
    include: { meals: { orderBy: { orderIndex: "asc" } } },
  });

  await notifyStudentMealPlan(
    updated.studentId,
    updated.name,
    updated.version,
    existing.publishedAt !== null,
  );

  await recordAuditLog({
    actorUserId,
    action: "MEAL_PLAN_PUBLISHED",
    entityType: "MealPlan",
    entityId: updated.id,
    metadata: { studentId: updated.studentId, version: updated.version },
  });

  return updated;
}

export async function duplicateMealPlan(
  nutritionistId: string,
  planId: string,
  targetStudentId: string,
  actorUserId: string,
) {
  const original = await db.mealPlan.findUnique({
    where: { id: planId },
    include: { meals: { orderBy: { orderIndex: "asc" } } },
  });
  if (!original || original.nutritionistId !== nutritionistId) {
    throw new HttpError(403, "FORBIDDEN_MEAL_PLAN", "Plano de origem não autorizado.");
  }
  await assertNutritionistOwnsPatient(nutritionistId, targetStudentId, actorUserId);

  // Cria uma cópia totalmente independente (sem alterar o plano original)
  return db.mealPlan.create({
    data: {
      nutritionistId,
      studentId: targetStudentId,
      name: `${original.name} (Cópia)`,
      goal: original.goal,
      status: "DRAFT",
      version: 1,
      generalGuidelines: original.generalGuidelines,
      restrictionsJson: original.restrictionsJson as Prisma.InputJsonValue,
      targetsJson: original.targetsJson as Prisma.InputJsonValue,
      showCaloriesToStudent: original.showCaloriesToStudent,
      showMacrosToStudent: original.showMacrosToStudent,
      meals: {
        create: original.meals.map((m) => ({
          slotType: m.slotType,
          title: m.title,
          scheduledTime: m.scheduledTime,
          orderIndex: m.orderIndex,
          modality: m.modality,
          notes: m.notes,
          configJson: m.configJson as Prisma.InputJsonValue,
        })),
      },
    },
    include: { meals: { orderBy: { orderIndex: "asc" } } },
  });
}

async function notifyStudentMealPlan(
  studentId: string,
  planName: string,
  version: number,
  isUpdate: boolean,
) {
  try {
    const student = await db.studentProfile.findUnique({
      where: { id: studentId },
      select: { userId: true, timezone: true },
    });
    if (!student) return;
    await createNotification({
      userId: student.userId,
      type: isUpdate ? "MEAL_PLAN_UPDATED" : "MEAL_PLAN_PUBLISHED",
      title: isUpdate ? "Plano alimentar atualizado" : "Novo plano alimentar disponível",
      body: `"${planName}" (v${version}) foi publicado pelo seu nutricionista.`,
      linkUrl: "/app/alimentacao",
      dedupeKey: `meal-plan:${studentId}:${planName}:v${version}`,
      timeZone: student.timezone,
    });
  } catch (err) {
    console.warn("[NOTIFY_MEAL_PLAN_WARNING]", err);
  }
}

export async function listMealPlanTemplates(nutritionistId: string) {
  return db.mealPlanTemplate.findMany({
    where: { nutritionistId },
    orderBy: { updatedAt: "desc" },
  });
}

export async function createMealPlanTemplate(
  nutritionistId: string,
  input: {
    name: string;
    goal?: string | null;
    notes?: string | null;
    meals: MealPlanMealInput[];
  },
) {
  return db.mealPlanTemplate.create({
    data: {
      nutritionistId,
      name: input.name.trim().slice(0, 120),
      goal: input.goal?.trim().slice(0, 200) || null,
      notes: input.notes?.trim() || null,
      mealsJson: input.meals as unknown as Prisma.InputJsonValue,
    },
  });
}

// ─── Área Alimentar do Aluno & Lista de Compras ──────────────────

export async function getStudentNutritionOverview(
  studentId: string,
  selectedDateParam?: string,
) {
  const profile = await db.studentProfile.findUnique({
    where: { id: studentId },
    select: { timezone: true },
  });
  const tz = normalizeTimezone(profile?.timezone);
  const todayDate = formatLocalDate(new Date(), tz);
  const selectedDate =
    selectedDateParam && DATE_PATTERN.test(selectedDateParam)
      ? selectedDateParam
      : todayDate;

  const [activeLink, activePlan, dayLogs, recentLogs, shoppingLists, appointments] =
    await Promise.all([
      db.nutritionistPatient.findFirst({
        where: { studentId, status: "ACTIVE" },
        include: {
          nutritionist: {
            include: { user: { select: { name: true } } },
          },
        },
      }),
      db.mealPlan.findFirst({
        where: { studentId, status: "PUBLISHED" },
        orderBy: { publishedAt: "desc" },
        include: { meals: { orderBy: { orderIndex: "asc" } } },
      }),
      db.mealLog.findMany({
        where: { studentId, localDate: selectedDate },
        orderBy: { loggedAt: "asc" },
      }),
      db.mealLog.findMany({
        where: { studentId },
        orderBy: { loggedAt: "desc" },
        take: 40,
      }),
      db.shoppingList.findMany({
        where: { studentId },
        orderBy: { updatedAt: "desc" },
        take: 5,
      }),
      db.nutritionAppointment.findMany({
        where: {
          studentId,
          scheduledDate: { gte: todayDate },
          status: "SCHEDULED",
        },
        orderBy: [{ scheduledDate: "asc" }, { scheduledTime: "asc" }],
        take: 5,
      }),
    ]);

  return {
    todayDate,
    selectedDate,
    nutritionist: activeLink
      ? {
          id: activeLink.nutritionistId,
          name: activeLink.nutritionist.user.name,
          clinicName: activeLink.nutritionist.clinicName,
          crn: activeLink.nutritionist.crn,
        }
      : null,
    activePlan: activePlan
      ? {
          id: activePlan.id,
          name: activePlan.name,
          goal: activePlan.goal,
          version: activePlan.version,
          validFrom: activePlan.validFrom,
          validUntil: activePlan.validUntil,
          generalGuidelines: activePlan.generalGuidelines,
          showCaloriesToStudent: activePlan.showCaloriesToStudent,
          showMacrosToStudent: activePlan.showMacrosToStudent,
          meals: activePlan.meals.map((m) => ({
            id: m.id,
            slotType: m.slotType,
            title: m.title,
            scheduledTime: m.scheduledTime,
            modality: m.modality,
            notes: m.notes,
            config: (m.configJson ?? {}) as MealConfigSpec,
          })),
        }
      : null,
    dayLogs,
    recentLogs,
    shoppingLists,
    upcomingAppointments: appointments.map((a) => ({
      id: a.id,
      title: a.title,
      scheduledDate: a.scheduledDate,
      scheduledTime: a.scheduledTime,
      status: a.status,
    })),
  };
}

export async function logStudentMeal(
  studentId: string,
  input: {
    mealPlanId?: string | null;
    mealPlanMealId?: string | null;
    mealTitleSnapshot: string;
    localDate?: string;
    loggedTime?: string | null;
    selectedOption?: string | null;
    items: Array<{ foodItemId?: string; name: string; grams: number }>;
    offPlanItems?: Array<{ name: string; grams?: number; notes?: string }>;
    isPartial?: boolean;
    notes?: string | null;
    clientMutationId?: string | null;
  },
) {
  if (input.clientMutationId) {
    const existing = await db.mealLog.findUnique({
      where: { clientMutationId: input.clientMutationId },
    });
    if (existing) {
      if (existing.studentId !== studentId) {
        throw new HttpError(403, "FORBIDDEN_MEAL_LOG", "Registro pertence a outro aluno.");
      }
      return existing;
    }
  }

  const profile = await db.studentProfile.findUnique({
    where: { id: studentId },
    select: { timezone: true },
  });
  const tz = normalizeTimezone(profile?.timezone);
  const safeDate =
    input.localDate && DATE_PATTERN.test(input.localDate)
      ? input.localDate
      : formatLocalDate(new Date(), tz);

  let planVersion: number | null = null;
  if (input.mealPlanId) {
    const plan = await db.mealPlan.findUnique({
      where: { id: input.mealPlanId },
      select: { studentId: true, version: true },
    });
    if (!plan || plan.studentId !== studentId) {
      throw new HttpError(
        403,
        "FORBIDDEN_MEAL_PLAN",
        "Plano alimentar não encontrado ou não pertence a este aluno.",
      );
    }
    planVersion = plan.version;
  }
  if (input.mealPlanMealId) {
    const meal = await db.mealPlanMeal.findUnique({
      where: { id: input.mealPlanMealId },
      select: { mealPlanId: true, mealPlan: { select: { studentId: true } } },
    });
    if (
      !meal ||
      meal.mealPlan.studentId !== studentId ||
      (input.mealPlanId && meal.mealPlanId !== input.mealPlanId)
    ) {
      throw new HttpError(
        403,
        "FORBIDDEN_MEAL_PLAN_MEAL",
        "Refeição não pertence ao plano alimentar deste aluno.",
      );
    }
  }

  return db.mealLog.create({
    data: {
      studentId,
      mealPlanId: input.mealPlanId || null,
      mealPlanMealId: input.mealPlanMealId || null,
      planVersion,
      mealTitleSnapshot: input.mealTitleSnapshot.trim().slice(0, 120),
      localDate: safeDate,
      loggedTime: input.loggedTime?.trim() || null,
      selectedOption: input.selectedOption?.trim() || null,
      itemsJson: input.items as unknown as Prisma.InputJsonValue,
      offPlanItemsJson: (input.offPlanItems ?? []) as unknown as Prisma.InputJsonValue,
      isPartial: Boolean(input.isPartial),
      notes: input.notes?.trim().slice(0, 400) || null,
      clientMutationId: input.clientMutationId ?? null,
    },
  });
}

export async function generateShoppingListForStudent(
  studentId: string,
  input: {
    title?: string;
    startDate: string;
    endDate: string;
    selectedMealItems: Array<{
      name: string;
      grams: number;
      category?: ShoppingCategoryKey;
      purchaseConversionFactor?: number | null;
    }>;
  },
) {
  const startDt = new Date(`${input.startDate}T12:00:00.000Z`);
  const endDt = new Date(`${input.endDate}T12:00:00.000Z`);
  const daysCount = Math.max(
    1,
    Math.min(60, Math.round((endDt.getTime() - startDt.getTime()) / (24 * 60 * 60 * 1000)) + 1),
  );

  const items = buildShoppingListFromEntries(
    input.selectedMealItems.map((i) => ({
      name: i.name,
      grams: i.grams,
      category: i.category ?? "OTHER",
      purchaseConversionFactor: i.purchaseConversionFactor ?? null,
    })),
    daysCount,
  );

  return db.shoppingList.create({
    data: {
      studentId,
      title: input.title?.trim() || `Lista ${input.startDate} a ${input.endDate}`,
      startDate: input.startDate,
      endDate: input.endDate,
      itemsJson: items as unknown as Prisma.InputJsonValue,
    },
  });
}

export async function updateShoppingListItems(
  studentId: string,
  listId: string,
  items: ShoppingListItemDTO[],
) {
  const existing = await db.shoppingList.findUnique({ where: { id: listId } });
  if (!existing || existing.studentId !== studentId) {
    throw new HttpError(403, "FORBIDDEN_SHOPPING_LIST", "Lista de compras não encontrada.");
  }
  return db.shoppingList.update({
    where: { id: listId },
    data: { itemsJson: items as unknown as Prisma.InputJsonValue },
  });
}

// ─── Agenda de Consultas ─────────────────────────────────────────

export async function listNutritionAppointments(nutritionistId: string) {
  const rows = await db.nutritionAppointment.findMany({
    where: { nutritionistId },
    orderBy: [{ scheduledDate: "asc" }, { scheduledTime: "asc" }],
    include: { student: { select: { user: { select: { name: true } } } } },
    take: 100,
  });
  return rows.map((r) => ({
    id: r.id,
    studentId: r.studentId,
    studentName: r.student.user.name,
    title: r.title,
    scheduledDate: r.scheduledDate,
    scheduledTime: r.scheduledTime,
    durationMin: r.durationMin,
    status: r.status,
    privateNotes: r.privateNotes,
    studentNotes: r.studentNotes,
    returnDate: r.returnDate,
  }));
}

export async function createNutritionAppointment(
  nutritionistId: string,
  actorUserId: string,
  input: {
    studentId: string;
    title?: string;
    scheduledDate: string;
    scheduledTime: string;
    durationMin?: number;
    privateNotes?: string | null;
    studentNotes?: string | null;
    returnDate?: string | null;
  },
) {
  await assertNutritionistOwnsPatient(nutritionistId, input.studentId, actorUserId);

  const durationMin = input.durationMin ? Math.max(15, Math.min(180, input.durationMin)) : 45;
  const appointment = await db.$transaction(async tx => {
    await assertNutritionBooking(tx, nutritionistId, input.studentId, input.scheduledDate, input.scheduledTime, durationMin);
    const routineItem = await tx.routineScheduledItem.create({
      data: {
        studentId: input.studentId,
        type: "CONSULTATION",
        title: input.title?.trim() || "Consulta Nutricional",
        description: input.studentNotes?.trim() || "Consulta agendada pelo nutricionista",
        scheduledDate: input.scheduledDate,
        scheduledTime: input.scheduledTime,
        status: "PENDING",
      },
    });

    return tx.nutritionAppointment.create({
      data: {
        nutritionistId,
        studentId: input.studentId,
        title: input.title?.trim() || "Consulta Nutricional",
        scheduledDate: input.scheduledDate,
        scheduledTime: input.scheduledTime,
        durationMin,
        privateNotes: input.privateNotes?.trim() || null,
        studentNotes: input.studentNotes?.trim() || null,
        returnDate: input.returnDate || null,
        routineItemId: routineItem.id,
      },
    });
  }, { isolationLevel: "Serializable" });

  const student = await db.studentProfile.findUnique({
    where: { id: input.studentId },
    select: { userId: true, timezone: true },
  });
  if (student) {
    await createNotification({
      userId: student.userId,
      type: "NUTRITION_CONSULTATION_SCHEDULED",
      title: "Consulta nutricional agendada",
      body: `${appointment.title} em ${appointment.scheduledDate} às ${appointment.scheduledTime}.`,
      linkUrl: "/app/alimentacao",
      dedupeKey: `nutri-appt:${appointment.id}`,
      timeZone: student.timezone,
    }).catch(() => undefined);
  }

  return appointment;
}

export async function updateNutritionAppointmentStatus(
  nutritionistId: string,
  appointmentId: string,
  actorUserId: string,
  input: {
    status: NutritionAppointmentStatus;
    scheduledDate?: string;
    scheduledTime?: string;
    privateNotes?: string | null;
  },
) {
  const existing = await db.nutritionAppointment.findUnique({
    where: { id: appointmentId },
  });
  if (!existing || existing.nutritionistId !== nutritionistId) {
    throw new HttpError(403, "FORBIDDEN_APPOINTMENT", "Consulta não autorizada.");
  }
  await assertNutritionistOwnsPatient(nutritionistId, existing.studentId, actorUserId);

  return db.$transaction(async tx => {
    if (input.status === "SCHEDULED" || input.status === "RESCHEDULED") {
      await assertNutritionBooking(tx, nutritionistId, existing.studentId,
        input.scheduledDate ?? existing.scheduledDate, input.scheduledTime ?? existing.scheduledTime,
        existing.durationMin, existing.id);
    }
    const updated = await tx.nutritionAppointment.update({
      where: { id: appointmentId, updatedAt: existing.updatedAt },
      data: {
        status: input.status,
        scheduledDate: input.scheduledDate ?? existing.scheduledDate,
        scheduledTime: input.scheduledTime ?? existing.scheduledTime,
        privateNotes:
          input.privateNotes !== undefined ? input.privateNotes : existing.privateNotes,
      },
    });

    if (existing.routineItemId) {
      await tx.routineScheduledItem
        .updateMany({
          where: { id: existing.routineItemId, studentId:existing.studentId },
          data: {
            scheduledDate: updated.scheduledDate,
            scheduledTime: updated.scheduledTime,
            status:
              updated.status === "COMPLETED"
                ? "COMPLETED"
                : updated.status === "CANCELLED"
                  ? "CANCELLED"
                  : updated.status === "NO_SHOW"
                    ? "MISSED"
                    : updated.status === "RESCHEDULED"
                      ? "RESCHEDULED"
                      : "PENDING",
          },
        });
    }
    return updated;
  }, { isolationLevel: "Serializable" });
}

// ─── Retenção de Pacientes (Nutricionista) ───────────────────────

export async function getNutritionistRetentionDashboard(nutritionistId: string) {
  const now = new Date();
  const today = formatLocalDate(now, "America/Sao_Paulo");

  const config = await db.nutritionistRetentionConfig.upsert({
    where: { nutritionistId },
    update: {},
    create: { nutritionistId },
  });

  const links = await db.nutritionistPatient.findMany({
    where: { nutritionistId, status: "ACTIVE" },
    include: {
      student: {
        include: {
          user: { select: { name: true, email: true, lastAccessAt: true } },
          mealPlans: {
            where: { nutritionistId, status: "PUBLISHED" },
            orderBy: { publishedAt: "desc" },
            take: 1,
          },
          mealLogs: { orderBy: { loggedAt: "desc" }, take: 1 },
          nutritionAppointments: {
            where: { nutritionistId, status: { in: ["NO_SHOW", "SCHEDULED"] } },
          },
        },
      },
    },
  });

  const patients = links.map((l) => {
    const st = l.student;
    const alerts: Array<{ category: string; label: string; detail: string }> = [];
    const daysSinceAccess = st.user.lastAccessAt
      ? diffDaysFloor(st.user.lastAccessAt, now)
      : null;
    const lastMealDate = st.mealLogs[0]?.localDate ?? null;
    const daysSinceMeal = lastMealDate
      ? diffDaysFloor(new Date(`${lastMealDate}T12:00:00.000Z`), now)
      : null;

    if (
      config.ruleNoAccessEnabled &&
      (daysSinceAccess === null || daysSinceAccess >= config.daysWithoutAccessAlert)
    ) {
      alerts.push({
        category: "NO_RECENT_ACCESS",
        label: "Sem acesso recente",
        detail:
          daysSinceAccess === null
            ? "Nenhum acesso registrado no app."
            : `Último acesso há ${daysSinceAccess} dia(s).`,
      });
    }
    if (
      config.ruleNoMealLogEnabled &&
      (daysSinceMeal === null || daysSinceMeal >= config.daysWithoutMealLogAlert)
    ) {
      alerts.push({
        category: "NO_RECENT_MEAL_LOG",
        label: "Sem registro alimentar",
        detail:
          "Ausência de registro no app não comprova que o paciente deixou de seguir o plano.",
      });
    }
    const plan = st.mealPlans[0];
    if (config.rulePlanExpiringEnabled && plan?.validUntil) {
      if (plan.validUntil < today) {
        alerts.push({
          category: "PLAN_EXPIRED",
          label: "Plano alimentar vencido",
          detail: `"${plan.name}" venceu em ${plan.validUntil}.`,
        });
      } else if (plan.validUntil <= addDaysToLocalDate(today, config.planExpiringDaysAhead)) {
        alerts.push({
          category: "PLAN_EXPIRING",
          label: "Plano vencendo",
          detail: `"${plan.name}" vence em ${plan.validUntil}.`,
        });
      }
    }
    if (config.ruleMissedAppointmentEnabled) {
      const noShow = st.nutritionAppointments.find((a) => a.status === "NO_SHOW");
      if (noShow) {
        alerts.push({
          category: "MISSED_APPOINTMENT",
          label: "Falta em consulta",
          detail: `${noShow.title} em ${noShow.scheduledDate}.`,
        });
      }
    }

    return {
      studentId: st.id,
      name: st.user.name,
      email: st.user.email,
      daysSinceAccess,
      daysSinceMeal,
      alerts,
    };
  });

  return {
    config,
    summary: {
      totalPatients: patients.length,
      inactivePatients: patients.filter((p) =>
        p.alerts.some((a) => a.category === "NO_RECENT_ACCESS" || a.category === "NO_RECENT_MEAL_LOG"),
      ).length,
      patientsNeedingAttention: patients.filter((p) => p.alerts.length > 0).length,
    },
    patients,
  };
}
