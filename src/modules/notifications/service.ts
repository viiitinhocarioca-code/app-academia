import type {
  NotificationEventType,
  Prisma,
  ProductCategory,
} from "@/generated/prisma/client";
import type { SessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isPushConfigured, queuePush } from "@/modules/push/service";
import {
  addDaysToLocalDate,
  formatLocalDate,
  getLocalDayOfWeek,
  normalizeTimezone,
} from "@/lib/timezone";
import { getTrainerRetentionDashboard } from "@/modules/retention/service";
import { HttpError } from "@/modules/tenant/guard";

export type NotificationCategoryFilter =
  | "ALL"
  | "WORKOUT"
  | "HYDRATION"
  | "NUTRITION"
  | "COMMERCIAL"
  | "ACHIEVEMENTS"
  | "ROUTINE";

const CATEGORY_EVENT_MAP: Record<
  Exclude<NotificationCategoryFilter, "ALL">,
  NotificationEventType[]
> = {
  WORKOUT: [
    "WORKOUT_PUBLISHED",
    "WORKOUT_UPDATED",
    "WORKOUT_SCHEDULED",
    "WORKOUT_COMPLETED",
    "FEEDBACK_RECEIVED",
    "RUNNING_SCHEDULED",
    "RUNNING_GOAL_COMPLETED",
    "PLAN_EXPIRING",
  ],
  HYDRATION: ["HYDRATION_REMINDER"],
  NUTRITION: [
    "MEAL_PLAN_PUBLISHED",
    "MEAL_PLAN_UPDATED",
    "MEAL_REMINDER",
    "NUTRITION_CONSULTATION_SCHEDULED",
    "NUTRITION_PLAN_EXPIRING",
  ],
  COMMERCIAL: ["COMMERCIAL_OFFER"],
  ACHIEVEMENTS: ["ACHIEVEMENT_UNLOCKED", "DAILY_GOAL_COMPLETED"],
  ROUTINE: [
    "ASSESSMENT_AVAILABLE",
    "REASSESSMENT_UPCOMING",
    "CONSULTATION_SCHEDULED",
    "STUDENT_INACTIVE",
    "STUDENT_RETURNED",
    "WEIGHING_SCHEDULED",
    "BODY_ASSESSMENT_SYNCED",
    "BODY_COMPARISON_AVAILABLE",
    "SCALE_RECONNECT_NEEDED",
  ],
};

export interface NotificationPreferenceDTO {
  inAppEnabled: boolean;
  pushEnabled: boolean;
  hydrationReminderEnabled: boolean;
  hydrationFrequencyMin: number;
  mealRemindersEnabled: boolean;
  quietHoursEnabled: boolean;
  quietStartTime: string;
  quietEndTime: string;
  mutedTypes: NotificationEventType[];
  commercialOffersEnabled: boolean;
  commercialCategories: ProductCategory[];
  commercialMaxPerWeek: number;
  hasPushSubscription: boolean;
}

export interface NotificationItemDTO {
  id: string;
  type: NotificationEventType;
  title: string;
  body: string;
  linkUrl: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface ScheduledNotificationDTO {
  id: string;
  type: NotificationEventType;
  title: string;
  body: string;
  linkUrl: string | null;
  scheduledFor: string;
  status: "PENDING" | "SENT" | "CANCELLED" | "SKIPPED";
}

function parseMinutesOfDay(hhmm: string, fallbackMinutes: number): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return fallbackMinutes;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return fallbackMinutes;
  return h * 60 + m;
}

function getCurrentMinutesInTimezone(now: Date, timeZone?: string): number {
  const safeTz = normalizeTimezone(timeZone);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: safeTz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return hour * 60 + minute;
}

export function isWithinQuietHours(
  pref: {
    quietHoursEnabled: boolean;
    quietStartTime: string;
    quietEndTime: string;
  },
  now: Date = new Date(),
  timeZone: string = "America/Sao_Paulo",
): boolean {
  if (!pref.quietHoursEnabled) return false;
  const start = parseMinutesOfDay(pref.quietStartTime, 22 * 60);
  const end = parseMinutesOfDay(pref.quietEndTime, 7 * 60);
  if (start === end) return false;
  const current = getCurrentMinutesInTimezone(now, timeZone);

  if (start > end) {
    // Janela noturna (ex.: 22:00 até 07:00)
    return current >= start || current < end;
  }
  return current >= start && current < end;
}

export function isWithinHydrationReminderWindow(
  goal: {
    reminderEnabled: boolean;
    reminderStartTime: string;
    reminderEndTime: string;
    reminderDaysOfWeek: number[];
  },
  now: Date = new Date(),
  timeZone: string = "America/Sao_Paulo",
): boolean {
  if (!goal.reminderEnabled) return false;
  const localDate = formatLocalDate(now, timeZone);
  const dow = getLocalDayOfWeek(localDate);
  if (
    goal.reminderDaysOfWeek &&
    goal.reminderDaysOfWeek.length > 0 &&
    !goal.reminderDaysOfWeek.includes(dow)
  ) {
    return false;
  }
  const start = parseMinutesOfDay(goal.reminderStartTime, 8 * 60);
  const end = parseMinutesOfDay(goal.reminderEndTime, 21 * 60);
  const current = getCurrentMinutesInTimezone(now, timeZone);
  if (start <= end) {
    return current >= start && current <= end;
  }
  return current >= start || current <= end;
}

function serializePreference(row: {
  inAppEnabled: boolean;
  pushEnabled: boolean;
  hydrationReminderEnabled: boolean;
  hydrationFrequencyMin: number;
  mealRemindersEnabled: boolean;
  quietHoursEnabled: boolean;
  quietStartTime: string;
  quietEndTime: string;
  mutedTypes: NotificationEventType[];
  commercialOffersEnabled: boolean;
  commercialCategories: ProductCategory[];
  commercialMaxPerWeek: number;
  pushSubscriptionJson: unknown;
}): NotificationPreferenceDTO {
  return {
    inAppEnabled: row.inAppEnabled,
    pushEnabled: row.pushEnabled,
    hydrationReminderEnabled: row.hydrationReminderEnabled,
    hydrationFrequencyMin: row.hydrationFrequencyMin,
    mealRemindersEnabled: row.mealRemindersEnabled,
    quietHoursEnabled: row.quietHoursEnabled,
    quietStartTime: row.quietStartTime,
    quietEndTime: row.quietEndTime,
    mutedTypes: row.mutedTypes,
    commercialOffersEnabled: row.commercialOffersEnabled,
    commercialCategories: row.commercialCategories,
    commercialMaxPerWeek: row.commercialMaxPerWeek,
    hasPushSubscription: Boolean(row.pushSubscriptionJson),
  };
}

export async function ensureNotificationPreference(userId: string) {
  return db.notificationPreference.upsert({
    where: { userId },
    update: {},
    create: {
      userId,
      inAppEnabled: true,
      pushEnabled: false,
      hydrationReminderEnabled: true,
      hydrationFrequencyMin: 120,
      mealRemindersEnabled: true,
      quietHoursEnabled: true,
      quietStartTime: "22:00",
      quietEndTime: "07:00",
      mutedTypes: [],
      commercialOffersEnabled: false,
      commercialCategories: [],
      commercialMaxPerWeek: 3,
    },
  });
}

export async function updateNotificationPreference(
  userId: string,
  input: {
    inAppEnabled?: boolean;
    pushEnabled?: boolean;
    hydrationReminderEnabled?: boolean;
    hydrationFrequencyMin?: number;
    mealRemindersEnabled?: boolean;
    quietHoursEnabled?: boolean;
    quietStartTime?: string;
    quietEndTime?: string;
    mutedTypes?: NotificationEventType[];
    commercialOffersEnabled?: boolean;
    commercialCategories?: ProductCategory[];
    commercialMaxPerWeek?: number;
    pushSubscriptionJson?: Record<string, unknown> | null;
  },
): Promise<NotificationPreferenceDTO> {
  const current = await ensureNotificationPreference(userId);
  const updated = await db.notificationPreference.update({
    where: { userId },
    data: {
      inAppEnabled: input.inAppEnabled ?? current.inAppEnabled,
      pushEnabled: input.pushEnabled ?? current.pushEnabled,
      hydrationReminderEnabled:
        input.hydrationReminderEnabled ?? current.hydrationReminderEnabled,
      hydrationFrequencyMin:
        input.hydrationFrequencyMin !== undefined
          ? Math.max(15, Math.min(720, Math.round(input.hydrationFrequencyMin)))
          : current.hydrationFrequencyMin,
      mealRemindersEnabled:
        input.mealRemindersEnabled ?? current.mealRemindersEnabled,
      quietHoursEnabled: input.quietHoursEnabled ?? current.quietHoursEnabled,
      quietStartTime: input.quietStartTime ?? current.quietStartTime,
      quietEndTime: input.quietEndTime ?? current.quietEndTime,
      mutedTypes: input.mutedTypes ?? current.mutedTypes,
      commercialOffersEnabled:
        input.commercialOffersEnabled ?? current.commercialOffersEnabled,
      commercialCategories:
        input.commercialCategories ?? current.commercialCategories,
      commercialMaxPerWeek:
        input.commercialMaxPerWeek !== undefined
          ? Math.max(1, Math.min(14, Math.round(input.commercialMaxPerWeek)))
          : current.commercialMaxPerWeek,
      pushSubscriptionJson:
        input.pushSubscriptionJson !== undefined
          ? (input.pushSubscriptionJson as Prisma.InputJsonValue)
          : (current.pushSubscriptionJson as Prisma.InputJsonValue),
    },
  });

  return serializePreference(updated);
}

export async function createNotification(input: {
  userId: string;
  trainerId?: string | null;
  type: NotificationEventType;
  title: string;
  body: string;
  linkUrl?: string | null;
  dedupeKey?: string | null;
  metadataJson?: Record<string, unknown>;
  respectPreferences?: boolean;
  timeZone?: string;
}): Promise<{
  created: boolean;
  skippedReason?: string;
  notification?: NotificationItemDTO;
}> {
  const pref = await ensureNotificationPreference(input.userId);

  if (input.respectPreferences !== false) {
    if (!pref.inAppEnabled || pref.mutedTypes.includes(input.type)) {
      return { created: false, skippedReason: "MUTED_BY_PREFERENCE" };
    }
    if (input.type === "COMMERCIAL_OFFER") {
      if (!pref.commercialOffersEnabled) {
        return { created: false, skippedReason: "COMMERCIAL_OPT_OUT" };
      }
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const recentCount = await db.notification.count({
        where: {
          userId: input.userId,
          type: "COMMERCIAL_OFFER",
          createdAt: { gte: sevenDaysAgo },
        },
      });
      if (recentCount >= Math.max(1, pref.commercialMaxPerWeek)) {
        return { created: false, skippedReason: "COMMERCIAL_WEEKLY_CAP" };
      }
    }
    if (
      input.type === "MEAL_REMINDER" &&
      (!pref.mealRemindersEnabled ||
        isWithinQuietHours(pref, new Date(), input.timeZone))
    ) {
      return { created: false, skippedReason: "QUIET_HOURS_OR_DISABLED" };
    }
    if (
      input.type === "HYDRATION_REMINDER" &&
      (!pref.hydrationReminderEnabled ||
        isWithinQuietHours(pref, new Date(), input.timeZone))
    ) {
      return { created: false, skippedReason: "QUIET_HOURS_OR_DISABLED" };
    }
  }

  if (input.dedupeKey) {
    const existing = await db.notification.findUnique({
      where: { dedupeKey: input.dedupeKey },
    });
    if (existing) {
      if (existing.userId !== input.userId) {
        return { created: false, skippedReason: "DUPLICATE_KEY_CONFLICT" };
      }
      return {
        created: false,
        skippedReason: "DUPLICATE",
        notification: {
          id: existing.id,
          type: existing.type,
          title: existing.title,
          body: existing.body,
          linkUrl: existing.linkUrl,
          readAt: existing.readAt ? existing.readAt.toISOString() : null,
          createdAt: existing.createdAt.toISOString(),
        },
      };
    }
  }

  try {
    const created = await db.notification.create({
      data: {
        userId: input.userId,
        trainerId: input.trainerId ?? null,
        type: input.type,
        title: input.title.trim().slice(0, 140),
        body: input.body.trim().slice(0, 500),
        linkUrl: input.linkUrl ?? null,
        dedupeKey: input.dedupeKey ?? null,
        metadataJson: (input.metadataJson ?? {}) as Prisma.InputJsonValue,
      },
    });
    if (pref.pushEnabled) {
      queuePush(input.userId, {
        title: created.title,
        body: created.body,
        url: created.linkUrl ?? "/app/notificacoes",
        tag: created.id,
      });
    }
    return {
      created: true,
      notification: {
        id: created.id,
        type: created.type,
        title: created.title,
        body: created.body,
        linkUrl: created.linkUrl,
        readAt: null,
        createdAt: created.createdAt.toISOString(),
      },
    };
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code?: string }).code === "P2002"
    ) {
      return { created: false, skippedReason: "DUPLICATE" };
    }
    throw err;
  }
}

export async function scheduleNotification(input: {
  userId: string;
  trainerId?: string | null;
  type: NotificationEventType;
  title: string;
  body: string;
  linkUrl?: string | null;
  scheduledFor: Date;
  dedupeKey?: string | null;
  metadataJson?: Record<string, unknown>;
}): Promise<ScheduledNotificationDTO> {
  if (input.dedupeKey) {
    const existing = await db.scheduledNotification.findUnique({
      where: { dedupeKey: input.dedupeKey },
    });
    if (existing && existing.userId === input.userId) {
      return {
        id: existing.id,
        type: existing.type,
        title: existing.title,
        body: existing.body,
        linkUrl: existing.linkUrl,
        scheduledFor: existing.scheduledFor.toISOString(),
        status: existing.status,
      };
    }
  }

  let created;
  try {
    created = await db.scheduledNotification.create({
      data: {
        userId: input.userId,
        trainerId: input.trainerId ?? null,
        type: input.type,
        title: input.title.trim().slice(0, 140),
        body: input.body.trim().slice(0, 500),
        linkUrl: input.linkUrl ?? null,
        scheduledFor: input.scheduledFor,
        dedupeKey: input.dedupeKey ?? null,
        metadataJson: (input.metadataJson ?? {}) as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    if (
      input.dedupeKey &&
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code?: string }).code === "P2002"
    ) {
      const raced = await db.scheduledNotification.findUnique({
        where: { dedupeKey: input.dedupeKey },
      });
      if (raced && raced.userId === input.userId) {
        return {
          id: raced.id,
          type: raced.type,
          title: raced.title,
          body: raced.body,
          linkUrl: raced.linkUrl,
          scheduledFor: raced.scheduledFor.toISOString(),
          status: raced.status,
        };
      }
    }
    throw err;
  }

  return {
    id: created.id,
    type: created.type,
    title: created.title,
    body: created.body,
    linkUrl: created.linkUrl,
    scheduledFor: created.scheduledFor.toISOString(),
    status: created.status,
  };
}

export async function processDueScheduledNotifications(
  user: SessionUser,
  now: Date = new Date(),
  timeZone: string = "America/Sao_Paulo",
): Promise<{ sentCount: number; skippedCount: number }> {
  const dueRows = await db.scheduledNotification.findMany({
    where: {
      userId: user.id,
      status: "PENDING",
      scheduledFor: { lte: now },
    },
    orderBy: { scheduledFor: "asc" },
    take: 25,
  });

  if (dueRows.length === 0) return { sentCount: 0, skippedCount: 0 };

  let sentCount = 0;
  let skippedCount = 0;

  let hydrationGoalMetToday = false;
  let withinHydroWindow = true;
  if (user.studentId) {
    const todayDate = formatLocalDate(now, timeZone);
    const [goal, hydroAgg] = await Promise.all([
      db.hydrationGoal.findUnique({ where: { studentId: user.studentId } }),
      db.hydrationLog.aggregate({
        where: { studentId: user.studentId, localDate: todayDate, deletedAt: null },
        _sum: { volumeMl: true },
      }),
    ]);
    if (goal) {
      hydrationGoalMetToday =
        goal.suspendWhenGoalMet && (hydroAgg._sum.volumeMl ?? 0) >= goal.dailyTargetMl;
      withinHydroWindow = isWithinHydrationReminderWindow(goal, now, timeZone);
    }
  }

  for (const row of dueRows) {
    if (
      row.type === "HYDRATION_REMINDER" &&
      (hydrationGoalMetToday || !withinHydroWindow)
    ) {
      await db.scheduledNotification.update({
        where: { id: row.id },
        data: { status: "SKIPPED" },
      });
      skippedCount += 1;
      continue;
    }

    const res = await createNotification({
      userId: row.userId,
      trainerId: row.trainerId,
      type: row.type,
      title: row.title,
      body: row.body,
      linkUrl: row.linkUrl,
      dedupeKey: row.dedupeKey ? `sched-sent:${row.dedupeKey}` : `sched-sent:${row.id}`,
      respectPreferences: true,
      timeZone,
    });

    await db.scheduledNotification.update({
      where: { id: row.id },
      data: {
        status: res.created ? "SENT" : "SKIPPED",
        sentAt: res.created ? new Date() : null,
      },
    });
    if (res.created) sentCount += 1;
    else skippedCount += 1;
  }

  return { sentCount, skippedCount };
}

export async function evaluateUserAutomatedNotifications(user: SessionUser) {
  const now = new Date();
  const pref = await ensureNotificationPreference(user.id);

  if (user.role === "STUDENT" && user.studentId) {
    const student = await db.studentProfile.findUnique({
      where: { id: user.studentId },
      select: { timezone: true },
    });
    const tz = normalizeTimezone(student?.timezone);
    const todayDate = formatLocalDate(now, tz);
    const threeDaysAhead = addDaysToLocalDate(todayDate, 3);
    const fiveDaysAheadDateObj = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);

    await processDueScheduledNotifications(user, now, tz);

    try {
      const { evaluateDueRoutineReminders } = await import("@/modules/reminders/service");
      await evaluateDueRoutineReminders(user, now);
    } catch (remErr) {
      console.warn("[ROUTINE_REMINDERS_EVAL_WARNING]", remErr);
    }

    const [
      hydrationGoal,
      todayHydrationLogs,
      upcomingReassessments,
      upcomingConsultations,
      expiringPlan,
    ] = await Promise.all([
      db.hydrationGoal.findUnique({ where: { studentId: user.studentId } }),
      db.hydrationLog.findMany({
        where: { studentId: user.studentId, localDate: todayDate, deletedAt: null },
        select: { volumeMl: true },
      }),
      db.routineScheduledItem.findMany({
        where: {
          studentId: user.studentId,
          type: "REASSESSMENT",
          status: "PENDING",
          scheduledDate: { gte: todayDate, lte: threeDaysAhead },
        },
        take: 3,
      }),
      db.routineScheduledItem.findMany({
        where: {
          studentId: user.studentId,
          type: "CONSULTATION",
          status: "PENDING",
          scheduledDate: { gte: todayDate, lte: threeDaysAhead },
        },
        take: 3,
      }),
      db.workoutPlan.findFirst({
        where: {
          studentId: user.studentId,
          isActive: true,
          status: "PUBLISHED",
          endsAt: { gte: now, lte: fiveDaysAheadDateObj },
        },
        select: { id: true, name: true, endsAt: true, trainerId: true },
      }),
    ]);

    // 1. Lembrete de hidratação respeitando janela, dias da semana, silêncio e suspensão ao bater a meta
    if (
      hydrationGoal &&
      pref.hydrationReminderEnabled &&
      !isWithinQuietHours(pref, now, tz) &&
      isWithinHydrationReminderWindow(hydrationGoal, now, tz)
    ) {
      const todayTotalMl = todayHydrationLogs.reduce((acc, row) => acc + row.volumeMl, 0);
      const shouldSuspend =
        hydrationGoal.suspendWhenGoalMet && todayTotalMl >= hydrationGoal.dailyTargetMl;
      if (!shouldSuspend && todayTotalMl < hydrationGoal.dailyTargetMl) {
        const freqMs = Math.max(15, hydrationGoal.reminderIntervalMin || pref.hydrationFrequencyMin) * 60 * 1000;
        const bucket = Math.floor(now.getTime() / freqMs);
        await createNotification({
          userId: user.id,
          type: "HYDRATION_REMINDER",
          title: "Hora de beber água!",
          body: `Você registrou ${todayTotalMl} ml de ${hydrationGoal.dailyTargetMl} ml hoje. Que tal registrar mais um copo?`,
          linkUrl: "/app/hidratacao",
          dedupeKey: `hydro:${user.studentId}:${todayDate}:${bucket}`,
          timeZone: tz,
        });
      }
    }

    // 2. Reavaliação próxima
    for (const item of upcomingReassessments) {
      await createNotification({
        userId: user.id,
        trainerId: item.trainerId,
        type: "REASSESSMENT_UPCOMING",
        title: "Reavaliação física próxima",
        body: `${item.title} agendada para ${item.scheduledDate}${item.scheduledTime ? ` às ${item.scheduledTime}` : ""}.`,
        linkUrl: "/app/rotina",
        dedupeKey: `reassessment:${item.id}`,
        timeZone: tz,
      });
    }

    // 3. Consulta agendada próxima
    for (const item of upcomingConsultations) {
      await createNotification({
        userId: user.id,
        trainerId: item.trainerId,
        type: "CONSULTATION_SCHEDULED",
        title: "Consulta agendada",
        body: `${item.title} em ${item.scheduledDate}${item.scheduledTime ? ` às ${item.scheduledTime}` : ""}.`,
        linkUrl: "/app/rotina",
        dedupeKey: `consultation:${item.id}`,
        timeZone: tz,
      });
    }

    // 4. Ficha próxima do vencimento (para aluno)
    if (expiringPlan?.endsAt) {
      await createNotification({
        userId: user.id,
        trainerId: expiringPlan.trainerId,
        type: "PLAN_EXPIRING",
        title: "Ficha próxima do vencimento",
        body: `Sua ficha "${expiringPlan.name}" vence em ${formatLocalDate(expiringPlan.endsAt, tz)}.`,
        linkUrl: "/app/treinos",
        dedupeKey: `plan-expiring-student:${expiringPlan.id}:${todayDate}`,
        timeZone: tz,
      });
    }
  }

  if (user.role === "TRAINER" && user.trainerId) {
    const todayUtc = formatLocalDate(now, "America/Sao_Paulo");
    await processDueScheduledNotifications(user, now, "America/Sao_Paulo");
    const retention = await getTrainerRetentionDashboard(user.trainerId);
    for (const student of retention.students.slice(0, 12)) {
      const inactiveAlert = student.alerts.find(
        (a) =>
          a.category === "NO_RECENT_ACCESS" ||
          a.category === "NO_RECENT_WORKOUT_LOG",
      );
      if (inactiveAlert) {
        await createNotification({
          userId: user.id,
          trainerId: user.trainerId,
          type: "STUDENT_INACTIVE",
          title: `Acompanhamento: ${student.name}`,
          body: inactiveAlert.detail,
          linkUrl: `/personal/retencao`,
          dedupeKey: `trainer-inactive:${user.trainerId}:${student.studentId}:${todayUtc}`,
        });
      }

      const returnedAlert = student.alerts.find(
        (a) => a.category === "STUDENT_RETURNED",
      );
      if (returnedAlert) {
        await createNotification({
          userId: user.id,
          trainerId: user.trainerId,
          type: "STUDENT_RETURNED",
          title: `Retorno aos treinos: ${student.name}`,
          body: returnedAlert.detail,
          linkUrl: `/personal/alunos/${student.studentId}`,
          dedupeKey: `trainer-returned:${user.trainerId}:${student.studentId}:${todayUtc}`,
        });
      }

      const planAlert = student.alerts.find((a) => a.category === "PLAN_EXPIRING");
      if (planAlert) {
        await createNotification({
          userId: user.id,
          trainerId: user.trainerId,
          type: "PLAN_EXPIRING",
          title: `Ficha vencendo: ${student.name}`,
          body: planAlert.detail,
          linkUrl: `/personal/alunos/${student.studentId}`,
          dedupeKey: `trainer-plan-exp:${user.trainerId}:${student.studentId}:${todayUtc}`,
        });
      }
    }
  }
}

export async function listUserNotifications(
  user: SessionUser,
  opts?: { unreadOnly?: boolean; category?: NotificationCategoryFilter },
) {
  try {
    await evaluateUserAutomatedNotifications(user);
  } catch (err) {
    console.warn("[NOTIFICATIONS_EVAL_WARNING]", err);
  }

  const category = opts?.category && opts.category !== "ALL" ? opts.category : null;
  const typeFilter = category ? CATEGORY_EVENT_MAP[category] : null;

  const [preference, rows, unreadCount, scheduledRows] = await Promise.all([
    ensureNotificationPreference(user.id),
    db.notification.findMany({
      where: {
        userId: user.id,
        ...(opts?.unreadOnly ? { readAt: null } : {}),
        ...(typeFilter ? { type: { in: typeFilter } } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
    db.notification.count({
      where: { userId: user.id, readAt: null },
    }),
    db.scheduledNotification.findMany({
      where: { userId: user.id, status: "PENDING" },
      orderBy: { scheduledFor: "asc" },
      take: 15,
    }),
  ]);

  const vapidConfigured = isPushConfigured();

  return {
    notifications: rows.map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      linkUrl: row.linkUrl,
      readAt: row.readAt ? row.readAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    })),
    scheduledReminders: scheduledRows.map((s) => ({
      id: s.id,
      type: s.type,
      title: s.title,
      body: s.body,
      linkUrl: s.linkUrl,
      scheduledFor: s.scheduledFor.toISOString(),
      status: s.status,
    })),
    unreadCount,
    preference: serializePreference(preference),
    webPushStatus: {
      vapidConfigured,
      supportsInAppRealtime: true,
      note: vapidConfigured
        ? "Chave VAPID configurada; entrega em segundo plano depende da permissão concedida no navegador e instalação PWA no iOS >= 16.4."
        : "Infraestrutura Web Push preparada no Service Worker, porém chaves VAPID ainda não estão configuradas neste ambiente. Notificações dentro do aplicativo funcionam normalmente.",
    },
  };
}

export async function markNotificationRead(
  userId: string,
  notificationId: string,
) {
  const existing = await db.notification.findUnique({
    where: { id: notificationId },
  });
  if (!existing) {
    throw new HttpError(404, "NOTIFICATION_NOT_FOUND", "Notificação não encontrada.");
  }
  if (existing.userId !== userId) {
    throw new HttpError(
      403,
      "NOTIFICATION_FORBIDDEN",
      "Acesso negado à notificação.",
    );
  }
  if (existing.readAt) return existing;

  return db.notification.update({
    where: { id: notificationId },
    data: { readAt: new Date() },
  });
}

export async function markAllNotificationsRead(userId: string) {
  const result = await db.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return { updatedCount: result.count };
}
