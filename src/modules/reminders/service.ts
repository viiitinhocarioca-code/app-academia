import type {
  NotificationEventType,
  Prisma,
  RoutineReminderType,
} from "@/generated/prisma/client";
import type { SessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  addDaysToLocalDate,
  formatLocalDate,
  getLocalDayOfWeek,
  normalizeTimezone,
} from "@/lib/timezone";
import { MIN_WEEKLY_GAP_DAYS } from "@/modules/forca/engine";
import {
  createNotification,
  ensureNotificationPreference,
  isWithinQuietHours,
} from "@/modules/notifications/service";
import { HttpError } from "@/modules/tenant/guard";

export type ReminderScheduleMode = "FIXED_TIMES" | "INTERVAL";
export type ReminderRecurrence = "ONCE" | "DAILY" | "WEEKLY";

export interface RoutineReminderDTO {
  id: string;
  activityType: RoutineReminderType;
  title: string;
  message: string;
  enabled: boolean;
  scheduleMode: ReminderScheduleMode;
  times: string[];
  intervalMinutes: number | null;
  windowStartTime: string | null;
  windowEndTime: string | null;
  leadMinutes: number;
  daysOfWeek: number[];
  startDate: string | null;
  recurrence: ReminderRecurrence;
  suppressIfCompleted: boolean;
  allowDuringQuietHours: boolean;
  snoozeUntil: string | null;
  targetRefType: string | null;
  targetRefId: string | null;
  targetLinkUrl: string | null;
  timezone: string;
  nextTriggerAt: string | null;
  lastTriggeredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_REMINDERS_PER_STUDENT = 30;
const MAX_TIMES_PER_REMINDER = 12;

export const DEFAULT_REMINDER_TEMPLATES: Record<
  RoutineReminderType,
  { title: string; message: string; linkUrl: string }
> = {
  SLEEP: {
    title: "Hora de dormir",
    message: "Hora de desacelerar. Prepare-se para descansar.",
    linkUrl: "/app/rotina#checkin",
  },
  MEAL: {
    title: "Lembrete de refeição",
    message: "Está na hora da sua refeição. Confira seu plano.",
    linkUrl: "/app/alimentacao",
  },
  HYDRATION: {
    title: "Pausa para água!",
    message: "Registre seu consumo de água para acompanhar sua meta.",
    linkUrl: "/app/hidratacao",
  },
  WORKOUT: {
    title: "Hora do treino",
    message: "Seu treino está previsto para agora.",
    linkUrl: "/app/treinos",
  },
  CHECK_IN: {
    title: "Check-in diário",
    message: "Como você está hoje? Registre seu check-in.",
    linkUrl: "/app/rotina#checkin",
  },
  MEDICATION: {
    // Texto neutro: aparece na tela bloqueada.
    title: "Lembrete do ApexFit",
    message: "Você tem um registro para fazer hoje.",
    linkUrl: "/app/forca#aplicacao",
  },
  HABIT: {
    title: "Lembrete da rotina",
    message: "Atividade pessoal prevista na sua rotina.",
    linkUrl: "/app/rotina",
  },
};

function parseMinutes(hhmm: string): number | null {
  const match = TIME_PATTERN.exec(hhmm.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatMinutes(total: number): string {
  const wrapped = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function normalizeTimesList(raw?: string[]): string[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<string>();
  for (const item of raw) {
    const trimmed = String(item).trim();
    if (TIME_PATTERN.test(trimmed)) {
      unique.add(trimmed);
    }
  }
  return Array.from(unique).sort().slice(0, MAX_TIMES_PER_REMINDER);
}

/**
 * Converte uma data/hora local (YYYY-MM-DD + HH:MM) em Date UTC exato no fuso informado,
 * tratando horário de verão (DST) de forma determinística via Intl.DateTimeFormat.
 */
export function localDateTimeToUtc(
  localDate: string,
  hhmm: string,
  timeZone: string,
): Date {
  const safeTz = normalizeTimezone(timeZone);
  const [y, m, d] = localDate.split("-").map(Number);
  const mins = parseMinutes(hhmm) ?? 8 * 60;
  const hh = Math.floor(mins / 60);
  const mm = mins % 60;

  const naiveUtcMs = Date.UTC(y, m - 1, d, hh, mm, 0, 0);
  const getOffsetMs = (utcMs: number): number => {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: safeTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(new Date(utcMs));
    const py = Number(parts.find((p) => p.type === "year")?.value ?? y);
    const pm = Number(parts.find((p) => p.type === "month")?.value ?? m);
    const pd = Number(parts.find((p) => p.type === "day")?.value ?? d);
    const ph = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
    const pmin = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
    const ps = Number(parts.find((p) => p.type === "second")?.value ?? "0");
    const asUtcMs = Date.UTC(py, pm - 1, pd, ph, pmin, ps, 0);
    return asUtcMs - utcMs;
  };

  const firstGuessOffset = getOffsetMs(naiveUtcMs);
  const candidate = naiveUtcMs - firstGuessOffset;
  const refinedOffset = getOffsetMs(candidate);
  return new Date(naiveUtcMs - refinedOffset);
}

/**
 * Gera os horários locais do dia (em HH:MM) para um lembrete, já considerando leadMinutes.
 */
export function expandDailyTriggerTimes(params: {
  scheduleMode: ReminderScheduleMode;
  times: string[];
  intervalMinutes: number | null;
  windowStartTime: string | null;
  windowEndTime: string | null;
  leadMinutes: number;
}): string[] {
  const lead = Math.max(0, Math.min(120, Math.round(params.leadMinutes || 0)));

  if (params.scheduleMode === "INTERVAL") {
    const startMin = parseMinutes(params.windowStartTime ?? "08:00") ?? 8 * 60;
    const endMin = parseMinutes(params.windowEndTime ?? "20:00") ?? 20 * 60;
    const step = Math.max(15, Math.min(360, Math.round(params.intervalMinutes ?? 60)));
    if (endMin < startMin) return [];
    const out: string[] = [];
    for (let t = startMin; t <= endMin && out.length < 48; t += step) {
      out.push(formatMinutes(t - lead));
    }
    return Array.from(new Set(out)).sort();
  }

  return Array.from(
    new Set(
      params.times
        .map((t) => parseMinutes(t))
        .filter((v): v is number => v !== null)
        .map((m) => formatMinutes(m - lead)),
    ),
  ).sort();
}

export function computeNextTriggerAt(
  reminder: {
    enabled: boolean;
    scheduleMode: ReminderScheduleMode;
    times: string[];
    intervalMinutes: number | null;
    windowStartTime: string | null;
    windowEndTime: string | null;
    leadMinutes: number;
    daysOfWeek: number[];
    startDate: string | null;
    recurrence: ReminderRecurrence;
    timezone: string;
    snoozeUntil?: Date | null;
  },
  afterNow: Date = new Date(),
): Date | null {
  if (!reminder.enabled) return null;

  if (reminder.snoozeUntil && reminder.snoozeUntil.getTime() > afterNow.getTime()) {
    return reminder.snoozeUntil;
  }

  const safeTz = normalizeTimezone(reminder.timezone);
  const dailyTimes = expandDailyTriggerTimes(reminder);
  if (dailyTimes.length === 0) return null;

  const allowedDays =
    reminder.daysOfWeek.length > 0 ? new Set(reminder.daysOfWeek) : new Set([0, 1, 2, 3, 4, 5, 6]);
  const todayLocal = formatLocalDate(afterNow, safeTz);
  const minDate =
    reminder.startDate && DATE_PATTERN.test(reminder.startDate) && reminder.startDate > todayLocal
      ? reminder.startDate
      : todayLocal;

  const maxLookahead = reminder.recurrence === "ONCE" ? 2 : 14;
  for (let offset = 0; offset <= maxLookahead; offset++) {
    const candidateDate = addDaysToLocalDate(minDate, offset);
    if (reminder.recurrence === "ONCE" && reminder.startDate && candidateDate !== reminder.startDate) {
      if (offset === 0 && reminder.startDate >= todayLocal) {
        // segue avaliando startDate
      } else {
        continue;
      }
    }
    const dow = getLocalDayOfWeek(candidateDate);
    if (reminder.recurrence !== "DAILY" && !allowedDays.has(dow)) {
      continue;
    }

    for (const hhmm of dailyTimes) {
      const candidateUtc = localDateTimeToUtc(candidateDate, hhmm, safeTz);
      if (candidateUtc.getTime() > afterNow.getTime()) {
        return candidateUtc;
      }
    }
    if (reminder.recurrence === "ONCE" && reminder.startDate && candidateDate === reminder.startDate) {
      break;
    }
  }

  return null;
}

function serializeReminder(row: {
  id: string;
  activityType: RoutineReminderType;
  title: string;
  message: string;
  enabled: boolean;
  scheduleMode: string;
  timesJson: unknown;
  intervalMinutes: number | null;
  windowStartTime: string | null;
  windowEndTime: string | null;
  leadMinutes: number;
  daysOfWeek: number[];
  startDate: string | null;
  recurrence: string;
  suppressIfCompleted: boolean;
  allowDuringQuietHours: boolean;
  snoozeUntil: Date | null;
  targetRefType: string | null;
  targetRefId: string | null;
  targetLinkUrl: string | null;
  timezone: string;
  nextTriggerAt: Date | null;
  lastTriggeredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): RoutineReminderDTO {
  const times = Array.isArray(row.timesJson)
    ? normalizeTimesList(row.timesJson as string[])
    : [];
  const scheduleMode: ReminderScheduleMode =
    row.scheduleMode === "INTERVAL" ? "INTERVAL" : "FIXED_TIMES";
  const recurrence: ReminderRecurrence =
    row.recurrence === "ONCE" || row.recurrence === "DAILY" ? row.recurrence : "WEEKLY";
  return {
    id: row.id,
    activityType: row.activityType,
    title: row.title,
    message: row.message,
    enabled: row.enabled,
    scheduleMode,
    times,
    intervalMinutes: row.intervalMinutes,
    windowStartTime: row.windowStartTime,
    windowEndTime: row.windowEndTime,
    leadMinutes: row.leadMinutes,
    daysOfWeek: row.daysOfWeek,
    startDate: row.startDate,
    recurrence,
    suppressIfCompleted: row.suppressIfCompleted,
    allowDuringQuietHours: row.allowDuringQuietHours,
    snoozeUntil: row.snoozeUntil ? row.snoozeUntil.toISOString() : null,
    targetRefType: row.targetRefType,
    targetRefId: row.targetRefId,
    targetLinkUrl: row.targetLinkUrl,
    timezone: row.timezone,
    nextTriggerAt: row.nextTriggerAt ? row.nextTriggerAt.toISOString() : null,
    lastTriggeredAt: row.lastTriggeredAt ? row.lastTriggeredAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapReminderToNotificationEvent(type: RoutineReminderType): NotificationEventType {
  switch (type) {
    case "HYDRATION":
      return "HYDRATION_REMINDER";
    case "MEAL":
      return "MEAL_REMINDER";
    case "WORKOUT":
      return "WORKOUT_SCHEDULED";
    case "MEDICATION":
      return "MEDICATION_REMINDER";
    default:
      return "CONSULTATION_SCHEDULED";
  }
}

/**
 * Reconcilia lembretes de refeições quando o plano alimentar muda, vence ou é substituído.
 * Nunca mantém ativo um alerta de refeição removida ou de plano inativo.
 */
export async function reconcileMealPlanReminders(studentId: string): Promise<{ disabledCount: number }> {
  const profile = await db.studentProfile.findUnique({
    where: { id: studentId },
    select: { timezone: true },
  });
  const tz = normalizeTimezone(profile?.timezone);
  const todayDate = formatLocalDate(new Date(), tz);

  const [activePlan, mealReminders] = await Promise.all([
    db.mealPlan.findFirst({
      where: {
        studentId,
        status: "PUBLISHED",
      },
      orderBy: { publishedAt: "desc" },
      include: { meals: { select: { id: true, title: true } } },
    }),
    db.routineReminder.findMany({
      where: {
        studentId,
        activityType: "MEAL",
        targetRefType: "MEAL_PLAN_MEAL",
      },
    }),
  ]);

  if (mealReminders.length === 0) return { disabledCount: 0 };

  const planValidNow =
    Boolean(activePlan) &&
    (!activePlan!.validUntil || activePlan!.validUntil >= todayDate);
  const validMealIds = new Set(planValidNow ? activePlan!.meals.map((m) => m.id) : []);

  let disabledCount = 0;
  for (const rem of mealReminders) {
    if (!rem.targetRefId || !validMealIds.has(rem.targetRefId)) {
      if (rem.enabled || rem.nextTriggerAt) {
        await db.routineReminder.update({
          where: { id: rem.id },
          data: { enabled: false, nextTriggerAt: null, snoozeUntil: null },
        });
        disabledCount += 1;
      }
    }
  }
  return { disabledCount };
}

export async function reconcileHabitReminder(habitId: string, studentId: string) {
  await db.routineReminder.updateMany({
    where: {
      studentId,
      targetRefType: "ROUTINE_HABIT",
      targetRefId: habitId,
    },
    data: { enabled: false, nextTriggerAt: null, snoozeUntil: null },
  });
}

export async function getStudentReminderContext(studentId: string) {
  await reconcileMealPlanReminders(studentId);
  const profile = await db.studentProfile.findUnique({
    where: { id: studentId },
    select: { timezone: true, userId: true },
  });
  if (!profile) {
    throw new HttpError(404, "STUDENT_NOT_FOUND", "Perfil do aluno não encontrado.");
  }
  const tz = normalizeTimezone(profile.timezone);
  const todayDate = formatLocalDate(new Date(), tz);

  const [reminders, pref, activeMealPlan, recentHabits, hydrationGoal] = await Promise.all([
    db.routineReminder.findMany({
      where: { studentId },
      orderBy: [{ enabled: "desc" }, { activityType: "asc" }, { createdAt: "desc" }],
    }),
    ensureNotificationPreference(profile.userId),
    db.mealPlan.findFirst({
      where: { studentId, status: "PUBLISHED" },
      orderBy: { publishedAt: "desc" },
      include: { meals: { orderBy: { orderIndex: "asc" } } },
    }),
    db.routineScheduledItem.findMany({
      where: {
        studentId,
        type: "HABIT",
        scheduledDate: { gte: todayDate },
        status: { not: "CANCELLED" },
      },
      orderBy: [{ scheduledDate: "asc" }, { scheduledTime: "asc" }],
      take: 20,
    }),
    db.hydrationGoal.findUnique({ where: { studentId } }),
  ]);

  const planValid =
    activeMealPlan &&
    (!activeMealPlan.validUntil || activeMealPlan.validUntil >= todayDate);

  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null;

  return {
    reminders: reminders.map(serializeReminder),
    timezone: tz,
    todayDate,
    preference: {
      inAppEnabled: pref.inAppEnabled,
      pushEnabled: pref.pushEnabled,
      quietHoursEnabled: pref.quietHoursEnabled,
      quietStartTime: pref.quietStartTime,
      quietEndTime: pref.quietEndTime,
      hasPushSubscription: Boolean(pref.pushSubscriptionJson),
    },
    pushCapabilities: {
      vapidConfigured: Boolean(vapidPublicKey),
      vapidPublicKey,
      note: vapidPublicKey
        ? "Web Push configurado. Em dispositivos iOS, instale o app na tela inicial (iOS >= 16.4) e permita notificações."
        : "Notificações nativas em segundo plano (Web Push) aguardam configuração de chaves VAPID neste ambiente. O centro interno de notificações e alertas locais durante uso ativo funcionam normalmente.",
    },
    hydrationTargetMl: hydrationGoal?.dailyTargetMl ?? 2500,
    availableMeals: planValid
      ? activeMealPlan.meals.map((m) => ({
          id: m.id,
          planId: activeMealPlan.id,
          title: m.title,
          scheduledTime: m.scheduledTime,
          slotType: m.slotType,
        }))
      : [],
    availableHabits: recentHabits.map((h) => ({
      id: h.id,
      title: h.title,
      scheduledDate: h.scheduledDate,
      scheduledTime: h.scheduledTime,
    })),
  };
}

export interface UpsertRoutineReminderInput {
  activityType: RoutineReminderType;
  title?: string;
  message?: string;
  enabled?: boolean;
  scheduleMode?: ReminderScheduleMode;
  times?: string[];
  intervalMinutes?: number | null;
  windowStartTime?: string | null;
  windowEndTime?: string | null;
  leadMinutes?: number;
  daysOfWeek?: number[];
  startDate?: string | null;
  recurrence?: ReminderRecurrence;
  suppressIfCompleted?: boolean;
  allowDuringQuietHours?: boolean;
  targetRefType?: string | null;
  targetRefId?: string | null;
}

function buildTargetLinkUrl(
  input: {
    activityType: RoutineReminderType;
    targetRefType?: string | null;
    targetRefId?: string | null;
  },
  mealPlanId?: string | null,
): string {
  if (input.activityType === "MEAL") {
    if (mealPlanId && input.targetRefId) {
      return `/app/alimentacao?planId=${encodeURIComponent(mealPlanId)}&mealId=${encodeURIComponent(input.targetRefId)}&returnTo=${encodeURIComponent("/app/rotina")}`;
    }
    return "/app/alimentacao";
  }
  return DEFAULT_REMINDER_TEMPLATES[input.activityType].linkUrl;
}

export async function createRoutineReminder(
  userId: string,
  studentId: string,
  input: UpsertRoutineReminderInput,
): Promise<RoutineReminderDTO> {
  const existingCount = await db.routineReminder.count({ where: { studentId } });
  if (existingCount >= MAX_REMINDERS_PER_STUDENT) {
    throw new HttpError(
      400,
      "REMINDER_LIMIT_REACHED",
      `Limite de ${MAX_REMINDERS_PER_STUDENT} lembretes atingido. Remova um lembrete antigo para criar outro.`,
    );
  }

  const profile = await db.studentProfile.findUnique({
    where: { id: studentId },
    select: { timezone: true },
  });
  if (!profile) {
    throw new HttpError(404, "STUDENT_NOT_FOUND", "Perfil do aluno não encontrado.");
  }
  const timezone = normalizeTimezone(profile.timezone);
  const template = DEFAULT_REMINDER_TEMPLATES[input.activityType];

  let mealPlanId: string | null = null;
  let targetRefType = input.targetRefType ?? null;
  let targetRefId = input.targetRefId ?? null;

  if (input.activityType === "MEAL" && input.targetRefId) {
    const meal = await db.mealPlanMeal.findUnique({
      where: { id: input.targetRefId },
      include: { mealPlan: { select: { id: true, studentId: true, status: true } } },
    });
    if (!meal || meal.mealPlan.studentId !== studentId || meal.mealPlan.status !== "PUBLISHED") {
      throw new HttpError(
        403,
        "FORBIDDEN_MEAL_REMINDER_TARGET",
        "Refeição não pertence ao plano ativo deste aluno.",
      );
    }
    mealPlanId = meal.mealPlan.id;
    targetRefType = "MEAL_PLAN_MEAL";
    targetRefId = meal.id;
  } else if (input.activityType === "HABIT" && input.targetRefId) {
    const habit = await db.routineScheduledItem.findUnique({
      where: { id: input.targetRefId },
      select: { id: true, studentId: true },
    });
    if (!habit || habit.studentId !== studentId) {
      throw new HttpError(
        403,
        "FORBIDDEN_HABIT_REMINDER_TARGET",
        "Atividade não pertence a este aluno.",
      );
    }
    targetRefType = "ROUTINE_HABIT";
    targetRefId = habit.id;
  }

  const scheduleMode: ReminderScheduleMode =
    input.scheduleMode === "INTERVAL" ? "INTERVAL" : "FIXED_TIMES";
  const recurrence: ReminderRecurrence =
    input.recurrence === "ONCE" || input.recurrence === "DAILY" ? input.recurrence : "WEEKLY";
  const times = scheduleMode === "FIXED_TIMES" ? normalizeTimesList(input.times) : [];
  if (scheduleMode === "FIXED_TIMES" && times.length === 0) {
    throw new HttpError(400, "INVALID_REMINDER_TIME", "Informe ao menos um horário válido (HH:MM).");
  }

  const intervalMinutes =
    scheduleMode === "INTERVAL"
      ? Math.max(15, Math.min(360, Math.round(input.intervalMinutes ?? 60)))
      : null;
  const windowStartTime =
    scheduleMode === "INTERVAL" && input.windowStartTime && TIME_PATTERN.test(input.windowStartTime)
      ? input.windowStartTime
      : scheduleMode === "INTERVAL"
        ? "08:00"
        : null;
  const windowEndTime =
    scheduleMode === "INTERVAL" && input.windowEndTime && TIME_PATTERN.test(input.windowEndTime)
      ? input.windowEndTime
      : scheduleMode === "INTERVAL"
        ? "20:00"
        : null;

  if (scheduleMode === "INTERVAL" && windowStartTime && windowEndTime) {
    const sm = parseMinutes(windowStartTime) ?? 0;
    const em = parseMinutes(windowEndTime) ?? 0;
    if (em <= sm) {
      throw new HttpError(
        400,
        "INVALID_INTERVAL_WINDOW",
        "O horário final do intervalo deve ser maior que o horário inicial.",
      );
    }
  }

  const daysOfWeek =
    Array.isArray(input.daysOfWeek) && input.daysOfWeek.length > 0
      ? Array.from(new Set(input.daysOfWeek.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))).sort()
      : [0, 1, 2, 3, 4, 5, 6];
  const leadMinutes = Math.max(0, Math.min(120, Math.round(input.leadMinutes ?? 0)));
  const startDate =
    input.startDate && DATE_PATTERN.test(input.startDate) ? input.startDate : null;
  const enabled = input.enabled ?? true;

  const nextTriggerAt = computeNextTriggerAt({
    enabled,
    scheduleMode,
    times,
    intervalMinutes,
    windowStartTime,
    windowEndTime,
    leadMinutes,
    daysOfWeek,
    startDate,
    recurrence,
    timezone,
  });

  const created = await db.routineReminder.create({
    data: {
      userId,
      studentId,
      activityType: input.activityType,
      title: (input.title?.trim() || template.title).slice(0, 120),
      message: (input.message?.trim() || template.message).slice(0, 220),
      enabled,
      scheduleMode,
      timesJson: times as unknown as Prisma.InputJsonValue,
      intervalMinutes,
      windowStartTime,
      windowEndTime,
      leadMinutes,
      daysOfWeek,
      startDate,
      recurrence,
      suppressIfCompleted: input.suppressIfCompleted ?? true,
      allowDuringQuietHours: input.allowDuringQuietHours ?? input.activityType === "SLEEP",
      targetRefType,
      targetRefId,
      targetLinkUrl: buildTargetLinkUrl(
        { activityType: input.activityType, targetRefType, targetRefId },
        mealPlanId,
      ),
      timezone,
      nextTriggerAt,
    },
  });

  return serializeReminder(created);
}

export async function updateRoutineReminder(
  studentId: string,
  reminderId: string,
  input: Partial<UpsertRoutineReminderInput>,
): Promise<RoutineReminderDTO> {
  const existing = await db.routineReminder.findUnique({ where: { id: reminderId } });
  if (!existing) {
    throw new HttpError(404, "REMINDER_NOT_FOUND", "Lembrete não encontrado.");
  }
  if (existing.studentId !== studentId) {
    throw new HttpError(403, "TENANT_FORBIDDEN", "Acesso negado ao lembrete.");
  }

  const nextType = input.activityType ?? existing.activityType;
  const scheduleMode: ReminderScheduleMode =
    input.scheduleMode !== undefined
      ? input.scheduleMode === "INTERVAL"
        ? "INTERVAL"
        : "FIXED_TIMES"
      : existing.scheduleMode === "INTERVAL"
        ? "INTERVAL"
        : "FIXED_TIMES";
  const currentTimes = Array.isArray(existing.timesJson)
    ? normalizeTimesList(existing.timesJson as string[])
    : [];
  const times =
    input.times !== undefined ? normalizeTimesList(input.times) : currentTimes;

  if (scheduleMode === "FIXED_TIMES" && times.length === 0) {
    throw new HttpError(400, "INVALID_REMINDER_TIME", "Informe ao menos um horário válido (HH:MM).");
  }

  const intervalMinutes =
    scheduleMode === "INTERVAL"
      ? Math.max(
          15,
          Math.min(360, Math.round(input.intervalMinutes ?? existing.intervalMinutes ?? 60)),
        )
      : null;
  const windowStartTime =
    scheduleMode === "INTERVAL"
      ? input.windowStartTime ?? existing.windowStartTime ?? "08:00"
      : null;
  const windowEndTime =
    scheduleMode === "INTERVAL"
      ? input.windowEndTime ?? existing.windowEndTime ?? "20:00"
      : null;
  const daysOfWeek =
    input.daysOfWeek && input.daysOfWeek.length > 0
      ? Array.from(new Set(input.daysOfWeek.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))).sort()
      : existing.daysOfWeek;
  const leadMinutes =
    input.leadMinutes !== undefined
      ? Math.max(0, Math.min(120, Math.round(input.leadMinutes)))
      : existing.leadMinutes;
  const recurrence: ReminderRecurrence =
    input.recurrence === "ONCE" || input.recurrence === "DAILY" || input.recurrence === "WEEKLY"
      ? input.recurrence
      : existing.recurrence === "ONCE" || existing.recurrence === "DAILY"
        ? existing.recurrence
        : "WEEKLY";
  const startDate =
    input.startDate !== undefined
      ? input.startDate && DATE_PATTERN.test(input.startDate)
        ? input.startDate
        : null
      : existing.startDate;
  const enabled = input.enabled ?? existing.enabled;

  const nextTriggerAt = computeNextTriggerAt({
    enabled,
    scheduleMode,
    times,
    intervalMinutes,
    windowStartTime,
    windowEndTime,
    leadMinutes,
    daysOfWeek,
    startDate,
    recurrence,
    timezone: existing.timezone,
    snoozeUntil: null,
  });

  const updated = await db.routineReminder.update({
    where: { id: reminderId },
    data: {
      activityType: nextType,
      title: input.title ? input.title.trim().slice(0, 120) : existing.title,
      message: input.message ? input.message.trim().slice(0, 220) : existing.message,
      enabled,
      scheduleMode,
      timesJson: times as unknown as Prisma.InputJsonValue,
      intervalMinutes,
      windowStartTime,
      windowEndTime,
      leadMinutes,
      daysOfWeek,
      startDate,
      recurrence,
      suppressIfCompleted: input.suppressIfCompleted ?? existing.suppressIfCompleted,
      allowDuringQuietHours: input.allowDuringQuietHours ?? existing.allowDuringQuietHours,
      snoozeUntil: null,
      nextTriggerAt,
    },
  });

  return serializeReminder(updated);
}

export async function snoozeRoutineReminder(
  studentId: string,
  reminderId: string,
  minutes: 5 | 10 | 15,
): Promise<RoutineReminderDTO> {
  const existing = await db.routineReminder.findUnique({ where: { id: reminderId } });
  if (!existing) {
    throw new HttpError(404, "REMINDER_NOT_FOUND", "Lembrete não encontrado.");
  }
  if (existing.studentId !== studentId) {
    throw new HttpError(403, "TENANT_FORBIDDEN", "Acesso negado ao lembrete.");
  }
  const safeMins = minutes === 5 || minutes === 10 || minutes === 15 ? minutes : 10;
  const snoozeUntil = new Date(Date.now() + safeMins * 60 * 1000);

  const updated = await db.routineReminder.update({
    where: { id: reminderId },
    data: {
      enabled: true,
      snoozeUntil,
      nextTriggerAt: snoozeUntil,
    },
  });
  return serializeReminder(updated);
}

export async function deleteRoutineReminder(
  studentId: string,
  reminderId: string,
): Promise<{ deleted: true }> {
  const existing = await db.routineReminder.findUnique({ where: { id: reminderId } });
  if (!existing) {
    throw new HttpError(404, "REMINDER_NOT_FOUND", "Lembrete não encontrado.");
  }
  if (existing.studentId !== studentId) {
    throw new HttpError(403, "TENANT_FORBIDDEN", "Acesso negado ao lembrete.");
  }
  await db.routineReminder.delete({ where: { id: reminderId } });
  return { deleted: true };
}

async function isReminderOccurrenceCompleted(
  studentId: string,
  reminder: {
    activityType: RoutineReminderType;
    targetRefType: string | null;
    targetRefId: string | null;
  },
  todayDate: string,
  timeZone: string,
): Promise<boolean> {
  switch (reminder.activityType) {
    case "HYDRATION": {
      const [goal, agg] = await Promise.all([
        db.hydrationGoal.findUnique({ where: { studentId } }),
        db.hydrationLog.aggregate({
          where: { studentId, localDate: todayDate, deletedAt: null },
          _sum: { volumeMl: true },
        }),
      ]);
      if (!goal) return false;
      return (agg._sum.volumeMl ?? 0) >= goal.dailyTargetMl;
    }
    case "MEAL": {
      if (!reminder.targetRefId) return false;
      const log = await db.mealLog.findFirst({
        where: {
          studentId,
          mealPlanMealId: reminder.targetRefId,
          localDate: todayDate,
          isPartial: false,
        },
        select: { id: true },
      });
      return Boolean(log);
    }
    case "CHECK_IN": {
      const ci = await db.dailyCheckIn.findUnique({
        where: { studentId_localDate: { studentId, localDate: todayDate } },
        select: { id: true },
      });
      return Boolean(ci);
    }
    case "WORKOUT": {
      const start = new Date(`${todayDate}T00:00:00.000Z`);
      start.setUTCDate(start.getUTCDate() - 1);
      const end = new Date(`${todayDate}T23:59:59.999Z`);
      end.setUTCDate(end.getUTCDate() + 1);
      const sessions = await db.workoutSession.findMany({
        where: {
          studentId,
          status: "COMPLETED",
          startedAt: { gte: start, lte: end },
        },
        select: { startedAt: true },
      });
      return sessions.some((s) => formatLocalDate(s.startedAt, timeZone) === todayDate);
    }
    case "HABIT": {
      if (!reminder.targetRefId) return false;
      const item = await db.routineScheduledItem.findUnique({
        where: { id: reminder.targetRefId },
        select: { status: true },
      });
      return item?.status === "COMPLETED";
    }
    case "MEDICATION": {
      // Semanal: se já aplicou há poucos dias, lembrar de novo poderia levar a uma dose repetida.
      const treatment = await db.medicationTreatment.findFirst({
        where: { studentId, active: true },
        orderBy: { createdAt: "desc" },
        select: { frequency: true },
      });
      const days = treatment?.frequency === "WEEKLY" ? MIN_WEEKLY_GAP_DAYS - 1 : 0;
      const application = await db.medicationApplication.findFirst({
        where: {
          studentId,
          localDate: { gte: addDaysToLocalDate(todayDate, -days), lte: todayDate },
          deletedAt: null,
        },
        select: { id: true },
      });
      return Boolean(application);
    }
    case "SLEEP":
    default:
      return false;
  }
}

/**
 * Avalia lembretes vencidos de forma idempotente (nunca duplica disparos).
 * Mantém privacidade na tela bloqueada (mensagens curtas e genéricas, sem alimentos/diagnósticos).
 */
export async function evaluateDueRoutineReminders(
  user: SessionUser,
  now: Date = new Date(),
): Promise<{ evaluated: number; fired: number; suppressed: number; deliveryMode: "IN_APP_FALLBACK" | "PUSH_PREPARED" }> {
  if (!user.studentId) {
    return { evaluated: 0, fired: 0, suppressed: 0, deliveryMode: "IN_APP_FALLBACK" };
  }

  await reconcileMealPlanReminders(user.studentId);

  const due = await db.routineReminder.findMany({
    where: {
      userId: user.id,
      studentId: user.studentId,
      enabled: true,
      OR: [
        { snoozeUntil: { lte: now } },
        { nextTriggerAt: { lte: now } },
      ],
    },
    orderBy: { nextTriggerAt: "asc" },
    take: 25,
  });

  if (due.length === 0) {
    return {
      evaluated: 0,
      fired: 0,
      suppressed: 0,
      deliveryMode: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
        ? "PUSH_PREPARED"
        : "IN_APP_FALLBACK",
    };
  }

  const pref = await ensureNotificationPreference(user.id);
  let fired = 0;
  let suppressed = 0;

  for (const rem of due) {
    const tz = normalizeTimezone(rem.timezone);
    const todayDate = formatLocalDate(now, tz);
    const triggerInstant = rem.snoozeUntil ?? rem.nextTriggerAt ?? now;
    const occurrenceBucket = Math.floor(triggerInstant.getTime() / 60000);

    const quietBlocked =
      !rem.allowDuringQuietHours && isWithinQuietHours(pref, now, tz);
    const alreadyCompleted =
      rem.suppressIfCompleted &&
      (await isReminderOccurrenceCompleted(user.studentId, rem, todayDate, tz));

    const nextTimes = Array.isArray(rem.timesJson)
      ? normalizeTimesList(rem.timesJson as string[])
      : [];
    const nextRecurrence: ReminderRecurrence =
      rem.recurrence === "ONCE" || rem.recurrence === "DAILY"
        ? rem.recurrence
        : "WEEKLY";
    const isOneShot = nextRecurrence === "ONCE" && !rem.snoozeUntil;
    const advancedNext = isOneShot
      ? null
      : computeNextTriggerAt(
          {
            enabled: true,
            scheduleMode: rem.scheduleMode === "INTERVAL" ? "INTERVAL" : "FIXED_TIMES",
            times: nextTimes,
            intervalMinutes: rem.intervalMinutes,
            windowStartTime: rem.windowStartTime,
            windowEndTime: rem.windowEndTime,
            leadMinutes: rem.leadMinutes,
            daysOfWeek: rem.daysOfWeek,
            startDate: rem.startDate,
            recurrence: nextRecurrence,
            timezone: tz,
            snoozeUntil: null,
          },
          new Date(Math.max(now.getTime(), triggerInstant.getTime())),
        );

    if (quietBlocked || alreadyCompleted) {
      suppressed += 1;
    } else {
      const linkUrl =
        rem.targetLinkUrl && rem.activityType === "MEAL" && rem.targetLinkUrl.includes("mealId=")
          ? `${rem.targetLinkUrl}${rem.targetLinkUrl.includes("date=") ? "" : `&date=${encodeURIComponent(todayDate)}`}`
          : rem.targetLinkUrl ?? DEFAULT_REMINDER_TEMPLATES[rem.activityType].linkUrl;

      const created = await createNotification({
        userId: user.id,
        type: mapReminderToNotificationEvent(rem.activityType),
        title: rem.title,
        body: rem.message,
        linkUrl,
        dedupeKey: `rem:${rem.id}:${occurrenceBucket}`,
        respectPreferences: false,
        metadataJson: {
          reminderId: rem.id,
          activityType: rem.activityType,
          source: "ROUTINE_REMINDER",
          deliveryStatus: "IN_APP_CONFIRMED",
        },
        timeZone: tz,
      });
      if (created.created) fired += 1;
      else suppressed += 1;
    }

    await db.routineReminder.update({
      where: { id: rem.id },
      data: {
        snoozeUntil: null,
        lastTriggeredAt: quietBlocked || alreadyCompleted ? rem.lastTriggeredAt : now,
        enabled: isOneShot ? false : rem.enabled,
        nextTriggerAt: isOneShot ? null : advancedNext,
      },
    });
  }

  return {
    evaluated: due.length,
    fired,
    suppressed,
    deliveryMode: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
      ? "PUSH_PREPARED"
      : "IN_APP_FALLBACK",
  };
}

/**
 * Dispara uma notificação de teste segura SEM criar registros de atividade no banco.
 */
export async function sendTestRoutineReminder(
  user: SessionUser,
  reminderId?: string,
) {
  let title = "Teste de lembrete — ApexFit";
  let body = "Seus lembretes estão ativos neste aplicativo. Nenhum registro de atividade foi criado.";
  let linkUrl = "/app/rotina?reminders=1";

  if (reminderId && user.studentId) {
    const rem = await db.routineReminder.findUnique({ where: { id: reminderId } });
    if (rem && rem.studentId === user.studentId) {
      title = `[Teste] ${rem.title}`;
      body = rem.message;
      linkUrl = rem.targetLinkUrl ?? linkUrl;
    }
  }

  const res = await createNotification({
    userId: user.id,
    type: "CONSULTATION_SCHEDULED",
    title,
    body,
    linkUrl,
    respectPreferences: false,
    metadataJson: { isTest: true },
  });

  return {
    ok: true,
    notification: res.notification ?? null,
    browserPreviewPayload: { title, body, url: linkUrl },
    note: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
      ? "Notificação de teste registrada na central interna."
      : "Notificação de teste registrada na central interna (chaves VAPID de push em segundo plano não configuradas neste ambiente).",
  };
}
