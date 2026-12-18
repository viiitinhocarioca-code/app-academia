import type { NotificationEventType, Prisma } from "@/generated/prisma/client";
import type { SessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  addDaysToLocalDate,
  formatLocalDate,
  normalizeTimezone,
} from "@/lib/timezone";
import { getTrainerRetentionDashboard } from "@/modules/retention/service";
import { HttpError } from "@/modules/tenant/guard";

export interface NotificationPreferenceDTO {
  inAppEnabled: boolean;
  pushEnabled: boolean;
  hydrationReminderEnabled: boolean;
  hydrationFrequencyMin: number;
  quietHoursEnabled: boolean;
  quietStartTime: string;
  quietEndTime: string;
  mutedTypes: NotificationEventType[];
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

function serializePreference(row: {
  inAppEnabled: boolean;
  pushEnabled: boolean;
  hydrationReminderEnabled: boolean;
  hydrationFrequencyMin: number;
  quietHoursEnabled: boolean;
  quietStartTime: string;
  quietEndTime: string;
  mutedTypes: NotificationEventType[];
  pushSubscriptionJson: unknown;
}): NotificationPreferenceDTO {
  return {
    inAppEnabled: row.inAppEnabled,
    pushEnabled: row.pushEnabled,
    hydrationReminderEnabled: row.hydrationReminderEnabled,
    hydrationFrequencyMin: row.hydrationFrequencyMin,
    quietHoursEnabled: row.quietHoursEnabled,
    quietStartTime: row.quietStartTime,
    quietEndTime: row.quietEndTime,
    mutedTypes: row.mutedTypes,
    hasPushSubscription: Boolean(row.pushSubscriptionJson),
  };
}

export async function ensureNotificationPreference(userId: string) {
  const existing = await db.notificationPreference.findUnique({
    where: { userId },
  });
  if (existing) return existing;
  return db.notificationPreference.create({
    data: {
      userId,
      inAppEnabled: true,
      pushEnabled: false,
      hydrationReminderEnabled: true,
      hydrationFrequencyMin: 120,
      quietHoursEnabled: true,
      quietStartTime: "22:00",
      quietEndTime: "07:00",
      mutedTypes: [],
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
    quietHoursEnabled?: boolean;
    quietStartTime?: string;
    quietEndTime?: string;
    mutedTypes?: NotificationEventType[];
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
      quietHoursEnabled: input.quietHoursEnabled ?? current.quietHoursEnabled,
      quietStartTime: input.quietStartTime ?? current.quietStartTime,
      quietEndTime: input.quietEndTime ?? current.quietEndTime,
      mutedTypes: input.mutedTypes ?? current.mutedTypes,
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

    const [hydrationGoal, todayHydrationLogs, upcomingReassessments, expiringPlan] =
      await Promise.all([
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

    // 1. Lembrete de hidratação respeitando frequência e janela de silêncio
    if (hydrationGoal && pref.hydrationReminderEnabled && !isWithinQuietHours(pref, now, tz)) {
      const todayTotalMl = todayHydrationLogs.reduce((acc, row) => acc + row.volumeMl, 0);
      if (todayTotalMl < hydrationGoal.dailyTargetMl) {
        const freqMs = Math.max(15, pref.hydrationFrequencyMin) * 60 * 1000;
        const bucket = Math.floor(now.getTime() / freqMs);
        await createNotification({
          userId: user.id,
          type: "HYDRATION_REMINDER",
          title: "Hora de se hidratar",
          body: `Você registrou ${todayTotalMl} ml de ${hydrationGoal.dailyTargetMl} ml hoje. Registre um copo ou garrafa de água.`,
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

    // 3. Ficha próxima do vencimento (para aluno)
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
  opts?: { unreadOnly?: boolean },
) {
  try {
    await evaluateUserAutomatedNotifications(user);
  } catch (err) {
    console.warn("[NOTIFICATIONS_EVAL_WARNING]", err);
  }

  const [preference, rows, unreadCount] = await Promise.all([
    ensureNotificationPreference(user.id),
    db.notification.findMany({
      where: {
        userId: user.id,
        ...(opts?.unreadOnly ? { readAt: null } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
    db.notification.count({
      where: { userId: user.id, readAt: null },
    }),
  ]);

  const vapidConfigured = Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);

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
