import type { SessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { notifyStrengthAlarms } from "@/modules/forca/service";
import { processDueScheduledNotifications } from "@/modules/notifications/service";
import { evaluateDueRoutineReminders } from "@/modules/reminders/service";
import { flushPush } from "./service";

/** Dispara o que venceu, mesmo com o app fechado. Pode rodar repetidas vezes sem duplicar avisos. */
export async function runNotificationTick(now: Date = new Date()) {
  const [reminders, scheduled] = await Promise.all([
    db.routineReminder.findMany({
      where: { enabled: true, OR: [{ snoozeUntil: { lte: now } }, { nextTriggerAt: { lte: now } }] },
      distinct: ["userId"],
      select: { userId: true },
      take: 500,
    }),
    db.scheduledNotification.findMany({
      where: { status: "PENDING", scheduledFor: { lte: now } },
      distinct: ["userId"],
      select: { userId: true },
      take: 500,
    }),
  ]);
  const userIds = [...new Set([...reminders, ...scheduled].map((r) => r.userId))];
  const users = await db.user.findMany({
    where: { id: { in: userIds }, isActive: true },
    include: { studentProfile: { select: { id: true, timezone: true } } },
  });
  let failures = 0;
  for (const u of users) {
    const user: SessionUser = {
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      isActive: u.isActive,
      trainerId: null,
      studentId: u.studentProfile?.id ?? null,
    };
    try {
      await evaluateDueRoutineReminders(user, now);
      await processDueScheduledNotifications(user, now, u.studentProfile?.timezone);
    } catch (error) {
      failures += 1;
      console.warn("[TICK_WARNING]", u.id, error instanceof Error ? error.message : error);
    }
  }
  const alarms = await notifyStrengthAlarms(now);
  await flushPush();
  return { users: users.length, failures, alarms };
}
