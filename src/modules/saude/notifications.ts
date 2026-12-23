/**
 * Minha Saúde — agenda notificações na infraestrutura existente (ScheduledNotification +
 * worker de push). Idempotente por dedupeKey; textos neutros (sem nome de medicamento,
 * salvo opt-in do aluno); respeita as categorias escolhidas e o fuso do aluno.
 * O lembrete de APLICAÇÃO usa o RoutineReminder do tratamento (ver service.syncReminder).
 */
import { db } from "@/lib/db";
import { addDaysToLocalDate, formatLocalDate, normalizeTimezone } from "@/lib/timezone";
import { createNotification, scheduleNotification } from "@/modules/notifications/service";
import { localDateTimeToUtc } from "@/modules/reminders/service";
import { NEUTRAL_REMINDER } from "./contracts";
import { lotBalance, stockAlerts } from "./rules";

const PREFIX = "saude:";

async function cancelPending(userId: string, keyPrefix: string, keep: Set<string>) {
  const pending = await db.scheduledNotification.findMany({
    where: { userId, status: "PENDING", dedupeKey: { startsWith: keyPrefix } },
    select: { id: true, dedupeKey: true },
  });
  const stale = pending.filter((p) => p.dedupeKey && !keep.has(p.dedupeKey)).map((p) => p.id);
  if (stale.length > 0) {
    await db.scheduledNotification.updateMany({ where: { id: { in: stale } }, data: { status: "CANCELLED" } });
  }
}

/** Recalcula as notificações do Minha Saúde do aluno. Seguro para chamar várias vezes. */
export async function syncHealthNotifications(studentId: string, now = new Date()): Promise<number> {
  const student = await db.studentProfile.findUnique({
    where: { id: studentId },
    select: { userId: true, timezone: true },
  });
  if (!student) return 0;
  const tz = normalizeTimezone(student.timezone);
  const today = formatLocalDate(now, tz);
  const prefs = await db.healthNotificationPreference.findUnique({ where: { studentId } });
  const enabled = new Set(prefs?.enabledCategories ?? []);
  const lead = prefs?.leadMinutes ?? 60;
  const userId = student.userId;
  let scheduled = 0;

  // Consultas e compromissos.
  const apptKeys = new Set<string>();
  if (enabled.has("APPOINTMENT") || enabled.has("EXAM") || enabled.has("ASSESSMENT")) {
    const appts = await db.healthAppointment.findMany({
      where: { studentId, status: "SCHEDULED", localDate: { gte: today, lte: addDaysToLocalDate(today, 60) } },
    });
    for (const a of appts) {
      const category = a.kind === "EXAM" ? "EXAM" : a.kind === "ASSESSMENT" ? "ASSESSMENT" : "APPOINTMENT";
      if (!enabled.has(category)) continue;
      const at = new Date(localDateTimeToUtc(a.localDate, a.localTime ?? "09:00", tz).getTime() - lead * 60_000);
      if (at <= now) continue;
      const key = `${PREFIX}appt:${a.id}:${a.localDate}T${a.localTime ?? "09:00"}:${lead}`;
      apptKeys.add(key);
      await scheduleNotification({
        userId,
        type: "CLINIC_APPOINTMENT_REMINDER",
        title: NEUTRAL_REMINDER.title,
        body: "Você tem um compromisso de saúde agendado.",
        linkUrl: "/app/saude/calendario",
        scheduledFor: at,
        dedupeKey: key,
        metadataJson: { module: "saude", category, refId: a.id },
      });
      scheduled += 1;
    }
  }
  await cancelPending(userId, `${PREFIX}appt:`, apptKeys);

  // Check-in diário: próximo horário configurado, se o dia ainda não tem check-in.
  const checkKeys = new Set<string>();
  if (enabled.has("CHECKIN")) {
    const time = prefs?.checkInTime ?? "20:00";
    for (const day of [today, addDaysToLocalDate(today, 1)]) {
      const at = localDateTimeToUtc(day, time, tz);
      if (at <= now) continue;
      const done = await db.healthDailyCheckIn.findUnique({
        where: { studentId_localDate: { studentId, localDate: day } },
        select: { id: true },
      });
      if (done) continue;
      const key = `${PREFIX}checkin:${day}:${time}`;
      checkKeys.add(key);
      await scheduleNotification({
        userId,
        type: "MEDICATION_REMINDER",
        title: NEUTRAL_REMINDER.title,
        body: "Que tal registrar como foi o seu dia?",
        linkUrl: "/app/saude/checkin",
        scheduledFor: at,
        dedupeKey: key,
        metadataJson: { module: "saude", category: "CHECKIN" },
      });
      scheduled += 1;
      break;
    }
  }
  await cancelPending(userId, `${PREFIX}checkin:`, checkKeys);

  // Estoque baixo e validade: no máximo um aviso por tipo por dia.
  if (enabled.has("STOCK") || enabled.has("EXPIRY")) {
    const lots = await db.healthInventoryLot.findMany({
      where: { studentId, archivedAt: null },
      include: { movements: { select: { quantity: true } } },
    });
    const alerts = stockAlerts(
      lots.map((l) => ({
        id: l.id,
        label: l.lotNumber ? `Lote ${l.lotNumber}` : "Item do estoque",
        balance: lotBalance(l.movements.map((m) => ({ quantity: Number(m.quantity) }))),
        expiresOn: l.expiresOn,
        stockUnit: l.stockUnit,
      })),
      today,
      prefs?.lowStockThreshold ?? 1,
    );
    const soon = new Date(now.getTime() + 60_000);
    if (enabled.has("STOCK") && alerts.some((a) => a.kind === "LOW_STOCK")) {
      await scheduleNotification({
        userId,
        type: "MEDICATION_REMINDER",
        title: NEUTRAL_REMINDER.title,
        body: "Vale conferir o seu estoque pessoal.",
        linkUrl: "/app/saude/estoque",
        scheduledFor: soon,
        dedupeKey: `${PREFIX}stock:${today}`,
        metadataJson: { module: "saude", category: "STOCK" },
      });
      scheduled += 1;
    }
    if (enabled.has("EXPIRY") && alerts.some((a) => a.kind === "EXPIRING_SOON" || a.kind === "EXPIRED")) {
      await scheduleNotification({
        userId,
        type: "MEDICATION_REMINDER",
        title: NEUTRAL_REMINDER.title,
        body: "Há item do seu estoque com validade para conferir.",
        linkUrl: "/app/saude/estoque",
        scheduledFor: soon,
        dedupeKey: `${PREFIX}expiry:${today}`,
        metadataJson: { module: "saude", category: "EXPIRY" },
      });
      scheduled += 1;
    }
  }
  return scheduled;
}

/**
 * Aviso por evento (equipe, dispositivos, relatórios). Respeita a categoria escolhida no
 * Minha Saúde e as preferências gerais (horário de silêncio). Texto sempre neutro.
 */
export async function notifyHealthEvent(
  studentId: string,
  category: "TEAM" | "DEVICES" | "REPORTS",
  payload: { title: string; body: string; linkUrl: string; dedupeKey?: string },
): Promise<boolean> {
  const [student, prefs] = await Promise.all([
    db.studentProfile.findUnique({ where: { id: studentId }, select: { userId: true, timezone: true } }),
    db.healthNotificationPreference.findUnique({ where: { studentId } }),
  ]);
  if (!student) return false;
  // Sem preferência salva, avisos de equipe ficam ligados (são necessários para responder convites).
  const enabled = prefs ? prefs.enabledCategories.includes(category) : category === "TEAM";
  if (!enabled) return false;
  try {
    await createNotification({
      userId: student.userId,
      type: "CARE_TEAM_NOTICE",
      title: payload.title,
      body: payload.body,
      linkUrl: payload.linkUrl,
      dedupeKey: payload.dedupeKey ?? null,
      respectPreferences: true,
      timeZone: normalizeTimezone(student.timezone),
    });
    return true;
  } catch {
    return false;
  }
}
